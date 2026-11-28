package com.ardia.phone

import android.graphics.Rect
import android.os.Looper
import android.webkit.WebView
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PageScrollCaptureTest {
    private val noPage = object : PageScrollCapture.Host {
        override fun capturableWebView(): WebView? = null

        override fun scrollBounds(): Rect = Rect(0, 0, 1080, 2000)
    }

    @Test
    fun aTileRequestTheSystemSendsWithoutItsSessionSignalOrAreaAnswersEmptyInsteadOfCrashing() {
        val capture = PageScrollCapture(noPage)
        val answers = mutableListOf<Rect>()
        capture.onScrollCaptureImageRequest(null, null, Rect(0, 0, 1080, 1180)) { answers.add(it) }
        capture.onScrollCaptureImageRequest(null, null, null) { answers.add(it) }
        capture.onScrollCaptureImageRequest(null, null, null, null)
        assertEquals(2, answers.size)
        assertTrue(answers.all { it.isEmpty })
    }

    @Test
    fun aPageThatCantBeCapturedIsNeverOffered() {
        val capture = PageScrollCapture(noPage)
        val offered = mutableListOf<Rect>()
        capture.onScrollCaptureSearch(null) { offered.add(it) }
        capture.onScrollCaptureSearch(null, null)
        assertEquals(1, offered.size)
        assertTrue(offered.single().isEmpty)
    }

    @Test
    fun startAndEndWithoutTheirArgumentsStillAnswerTheSystem() {
        val capture = PageScrollCapture(noPage)
        var started = 0
        var ended = 0
        capture.onScrollCaptureStart(null, null) { started += 1 }
        capture.onScrollCaptureStart(null, null, null)
        shadowOf(Looper.getMainLooper()).idle()
        capture.onScrollCaptureEnd { ended += 1 }
        capture.onScrollCaptureEnd(null)
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals(1, started)
        assertEquals(1, ended)
        val answers = mutableListOf<Rect>()
        capture.onScrollCaptureImageRequest(null, null, Rect(0, 0, 1080, 1180)) { answers.add(it) }
        assertTrue(answers.single().isEmpty)
    }
}
