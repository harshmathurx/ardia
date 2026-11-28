package com.ardia.phone

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.graphics.HardwareRenderer
import android.graphics.Rect
import android.graphics.RenderNode
import android.os.Build
import android.os.CancellationSignal
import android.os.SystemClock
import android.util.Log
import android.view.Choreographer
import android.view.ScrollCaptureCallback
import android.view.ScrollCaptureSession
import android.view.Surface
import android.webkit.WebView
import androidx.annotation.RequiresApi
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.ardia.browser.PageCapture
import java.util.function.Consumer
import kotlin.coroutines.cancellation.CancellationException
import kotlin.coroutines.resume
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

@RequiresApi(Build.VERSION_CODES.S)
internal class PageScrollCapture(private val host: Host) : ScrollCaptureCallback {
    interface Host {
        fun capturableWebView(): WebView?

        fun scrollBounds(): Rect
    }

    enum class Outcome(val wire: String) { Started("started"), Complete("complete"), Cancelled("cancelled"), Failed("failed") }

    private class Session(val web: WebView, val key: String, val start: Int, val viewport: Int, val scrollBar: Boolean, val startedAt: Long) {
        val node = RenderNode("ardiaScrollCapture")
        private var renderer: HardwareRenderer? = null
        private var surface: Surface? = null
        var marked = false
        var fixedHidden = false
        var cut = false
        var failed = false
        var tiles = 0

        fun rendererFor(target: Surface): HardwareRenderer {
            val current = renderer
            if (current != null && surface === target) return current
            current?.destroy()
            return HardwareRenderer().also {
                it.setContentRoot(node)
                it.setSurface(target)
                renderer = it
                surface = target
            }
        }

        fun release() {
            renderer?.destroy()
            renderer = null
            surface = null
            node.discardDisplayList()
        }
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val turns = Mutex()
    private var session: Session? = null

    override fun onScrollCaptureSearch(signal: CancellationSignal, onReady: Consumer<Rect>) {
        val web = host.capturableWebView()
        val bounds = host.scrollBounds()
        if (web == null || bounds.isEmpty) {
            onReady.accept(Rect())
            return
        }
        val job = scope.launch {
            val zoomed = evaluateNumber(web, PageScrollScripts.ZOOMED, SEARCH_WAIT_MILLIS)
            val offered = zoomed == 0 && host.capturableWebView() === web
            lab { if (offered) "offered ${bounds.width()}x${bounds.height()}" else "refused: ${if (zoomed == null) "the page didn't answer" else if (zoomed != 0) "pinch-zoomed" else "the page changed"}" }
            onReady.accept(if (offered) Rect(bounds) else Rect())
        }
        signal.setOnCancelListener { job.cancel() }
    }

    override fun onScrollCaptureStart(captureSession: ScrollCaptureSession, signal: CancellationSignal, onReady: Runnable) {
        val job = scope.launch {
            turns.withLock {
                finish()
                session = host.capturableWebView()?.let { begin(it) }
            }
            onReady.run()
        }
        signal.setOnCancelListener {
            job.cancel()
            scope.launch { withContext(NonCancellable) { turns.withLock { finish() } } }
        }
    }

    override fun onScrollCaptureImageRequest(captureSession: ScrollCaptureSession, signal: CancellationSignal, captureArea: Rect, onComplete: Consumer<Rect>) {
        val area = Rect(captureArea)
        val width = captureSession.scrollBounds.width()
        val job = scope.launch {
            val captured = try {
                turns.withLock { tile(captureSession, width, area) }
            } catch (cancelled: CancellationException) {
                session?.cut = true
                throw cancelled
            }
            onComplete.accept(captured)
        }
        signal.setOnCancelListener { job.cancel() }
    }

    override fun onScrollCaptureEnd(onReady: Runnable) {
        scope.launch {
            withContext(NonCancellable) { turns.withLock { finish() } }
            onReady.run()
        }
    }

    private suspend fun begin(web: WebView): Session? {
        val begun = Session(web, PageScrollScripts.newKey(), web.scrollY, web.height, web.isVerticalScrollBarEnabled, SystemClock.uptimeMillis())
        when (evaluateNumber(web, PageScrollScripts.script(PageScrollScripts.MARK, begun.key))) {
            1 -> begun.marked = true
            2 -> {
                lab { "refused at start: pinch-zoomed" }
                return null
            }
            else -> {
                lab { "refused at start: the page didn't answer" }
                return null
            }
        }
        web.isVerticalScrollBarEnabled = false
        report(Outcome.Started)
        lab { "started at ${begun.start} in a ${web.width}x${begun.viewport} viewport" }
        return begun
    }

    private suspend fun tile(captureSession: ScrollCaptureSession, width: Int, area: Rect): Rect {
        val current = session ?: return Rect()
        if (current.failed) return Rect()
        val web = current.web
        if (!web.isAttachedToWindow || web.width != width || web.height != current.viewport) return failed(current, "the page view changed")
        val pageHeight = ScrollCapturePlan.pageHeight(reportedHeight(web), current.viewport)
        val wantsFixed = ScrollCapturePlan.withinStart(area.top, area.bottom, current.viewport)
        if (wantsFixed == current.fixedHidden) {
            val source = if (wantsFixed) PageScrollScripts.SHOW_FIXED else PageScrollScripts.HIDE_FIXED
            val changed = evaluateNumber(web, PageScrollScripts.script(source, current.key)) ?: return failed(current, "the page didn't answer")
            if (changed < 0) return failed(current, "the page changed")
            current.fixedHidden = !wantsFixed
        }
        val target = ScrollCapturePlan.scrollFor(current.start, area.top, area.bottom, current.viewport, pageHeight)
        val scale = scaleOf(web)
        val scriptLanded = evaluateNumber(web, PageScrollScripts.script(PageScrollScripts.SCROLL, current.key, ScrollCapturePlan.cssPixels(target, scale))) ?: return failed(current, "the page didn't answer")
        if (scriptLanded < 0) return failed(current, "the page changed")
        awaitPaint(web)
        delay(SETTLE_MILLIS)
        awaitPaint(web)
        if (!ScrollCapturePlan.landedWhereAsked(scriptLanded, scale, web.scrollY)) {
            awaitPaint(web)
            lab { "scroll settled late: the page said ${scriptLanded}css, the view ${web.scrollY}px" }
        }
        val landed = web.scrollY
        val planned = ScrollCapturePlan.tile(current.start, area.top, area.bottom, landed, current.viewport, pageHeight)
        if (planned == null) {
            lab { "tile ${area.top}..${area.bottom}: outside the page (height $pageHeight)" }
            return Rect()
        }
        val shot = drawn(web) ?: return failed(current, "the page didn't draw")
        try {
            currentCoroutineContext().ensureActive()
            val node = current.node
            node.setPosition(0, 0, width, planned.rows)
            val canvas = node.beginRecording(width, planned.rows)
            try {
                canvas.drawBitmap(shot, Rect(0, planned.sourceTop, shot.width, planned.sourceTop + planned.rows), Rect(0, 0, width, planned.rows), null)
            } finally {
                node.endRecording()
            }
            val renderer = current.rendererFor(captureSession.surface)
            val committed = withTimeoutOrNull(COMMIT_WAIT_MILLIS) {
                suspendCancellableCoroutine { continuation ->
                    renderer.createRenderRequest().setFrameCommitCallback({ it.run() }) { if (continuation.isActive) continuation.resume(Unit) }.syncAndDraw()
                }
            }
            if (committed == null) return failed(current, "the tile never reached the capture surface")
        } catch (gone: IllegalStateException) {
            return failed(current, "the capture surface is gone")
        } catch (gone: IllegalArgumentException) {
            return failed(current, "the capture surface is gone")
        } finally {
            shot.recycle()
        }
        current.tiles += 1
        lab { "tile ${area.top}..${area.bottom}: drew ${planned.top}..${planned.bottom} from scroll $landed${if (wantsFixed) " with fixed elements" else ""}" }
        return Rect(area.left, planned.top, area.right, planned.bottom)
    }

    private fun failed(current: Session, reason: String): Rect {
        current.failed = true
        lab { "failed: $reason" }
        return Rect()
    }

    private suspend fun finish() {
        val ended = session ?: return
        session = null
        ended.release()
        val web = ended.web
        web.isVerticalScrollBarEnabled = ended.scrollBar
        val restored = evaluateNumber(web, PageScrollScripts.script(PageScrollScripts.SHOW_FIXED, ended.key, ScrollCapturePlan.cssPixels(ended.start, scaleOf(web))))
        evaluateNumber(web, PageScrollScripts.script(PageScrollScripts.DROP, ended.key))
        val outcome = when {
            ended.failed || restored == null || restored < 0 -> Outcome.Failed
            ended.cut -> Outcome.Cancelled
            else -> Outcome.Complete
        }
        report(outcome)
        lab { "ended ${outcome.wire} after ${ended.tiles} tile(s) in ${SystemClock.uptimeMillis() - ended.startedAt} ms; ${if (restored != null && restored >= 0) "restored the styles and the scroll to ${ended.start}" else "the page changed, so its scroll is left alone"}" }
    }

    private fun report(outcome: Outcome) {
        PhonePages.pageSink?.invoke(mapOf("name" to EVENT, "outcome" to outcome.wire))
    }

    @Suppress("DEPRECATION")
    private fun scaleOf(web: WebView): Double = web.scale.toDouble()

    @Suppress("DEPRECATION")
    private fun reportedHeight(web: WebView): Double = web.contentHeight.toDouble() * web.scale

    private suspend fun drawn(web: WebView): Bitmap? {
        val region = Rect(0, 0, web.width, web.height)
        val first = PageCapture.drawView(web, region, web.width, web.height)
        if (!PageCapture.isBlank(first, blackIsBlank = true)) return first
        first.recycle()
        awaitPaint(web)
        val second = PageCapture.drawView(web, region, web.width, web.height)
        if (!PageCapture.isBlank(second, blackIsBlank = false)) return second
        second.recycle()
        return null
    }

    @SuppressLint("RequiresFeature")
    private suspend fun awaitPaint(web: WebView) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.VISUAL_STATE_CALLBACK)) {
            withTimeoutOrNull(VISUAL_STATE_WAIT_MILLIS) {
                suspendCancellableCoroutine { continuation ->
                    WebViewCompat.postVisualStateCallback(web, visualRequests++) { if (continuation.isActive) continuation.resume(Unit) }
                }
            }
        }
        withTimeoutOrNull(FRAME_WAIT_MILLIS) {
            suspendCancellableCoroutine { continuation ->
                val callback = Choreographer.FrameCallback { if (continuation.isActive) continuation.resume(Unit) }
                Choreographer.getInstance().postFrameCallback(callback)
                continuation.invokeOnCancellation { Choreographer.getInstance().removeFrameCallback(callback) }
            }
        }
    }

    private suspend fun evaluateNumber(web: WebView, script: String, wait: Long = SCRIPT_WAIT_MILLIS): Int? = withTimeoutOrNull(wait) {
        suspendCancellableCoroutine { continuation ->
            web.evaluateJavascript(script) { result -> if (continuation.isActive) continuation.resume(result?.toIntOrNull()) }
        }
    }

    private inline fun lab(line: () -> String) {
        if (PhoneLab.isOn) Log.i("PAGELAB", "PAGELAB scroll capture ${line()}")
    }

    companion object {
        const val EVENT = "pages.scrollCapture"
        private const val SETTLE_MILLIS = 80L
        private const val VISUAL_STATE_WAIT_MILLIS = 500L
        private const val FRAME_WAIT_MILLIS = 100L
        private const val SCRIPT_WAIT_MILLIS = 2_000L
        private const val SEARCH_WAIT_MILLIS = 400L
        private const val COMMIT_WAIT_MILLIS = 1_000L
        private var visualRequests = 0L
    }
}
