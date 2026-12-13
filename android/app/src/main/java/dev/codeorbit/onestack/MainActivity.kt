package dev.codeorbit.onestack

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Opens the OneStack dashboard. If the local server is not running, it asks Termux (through the
 * RUN_COMMAND intent) to run assets/start-onestack.sh, waits until the server answers, then shows
 * the dashboard in a WebView.
 */
class MainActivity : Activity() {

    companion object {
        const val SERVER_URL = "http://127.0.0.1:3000"
        const val TERMUX_PKG = "com.termux"
        const val PERM_RUN_COMMAND = "com.termux.permission.RUN_COMMAND"
        const val REQ_PERMISSION = 11
        const val POLL_MS = 2000L

        // false: run the commands in a Termux session without pulling Termux to the front,
        //        so this app stays on screen (open Termux with the button to watch the logs).
        // true:  also bring Termux to the front. Needs "Display over other apps" for Termux.
        const val OPEN_TERMUX_ON_START = false

        const val SETUP_HINT =
            "প্রথমবার শুধু একবার Termux-এ এই কমান্ড দিন, তারপর Termux পুরোপুরি বন্ধ করে আবার খুলুন:\n\n" +
                "mkdir -p ~/.termux && echo 'allow-external-apps=true' >> ~/.termux/termux.properties"
    }

    private val ui = Handler(Looper.getMainLooper())
    private lateinit var web: WebView
    private lateinit var splash: LinearLayout
    private lateinit var statusView: TextView
    private lateinit var hintView: TextView
    private lateinit var spinner: ProgressBar
    private lateinit var btnTermux: Button
    private lateinit var btnRetry: Button

    private var waitStartedAt = 0L
    private var showing = false
    private var destroyed = false

    // ---------------------------------------------------------------- lifecycle

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
        begin()
    }

    override fun onDestroy() {
        destroyed = true
        ui.removeCallbacksAndMessages(null)
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (showing && web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray,
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != REQ_PERMISSION) return
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
            launchTermux()
        } else {
            showProblem(
                "Termux চালানোর অনুমতি লাগবে",
                "Settings → Apps → OneStack Orbit → Permissions → Additional permissions → " +
                    "\"Run commands in Termux environment\" → Allow",
                "Settings খুলুন",
            ) {
                startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")),
                )
            }
        }
    }

    // ---------------------------------------------------------------- flow

    private fun begin() {
        waitStartedAt = System.currentTimeMillis()
        showSplash()
        setStatus("সার্ভার চেক করা হচ্ছে…", spin = true)
        thread {
            val up = ping()
            ui.post {
                if (destroyed) return@post
                if (up) showDashboard() else prepareTermux()
            }
        }
    }

    private fun prepareTermux() {
        if (!isTermuxInstalled()) {
            showProblem(
                "Termux ইনস্টল করা নেই",
                "F-Droid থেকে Termux ইনস্টল করে এই অ্যাপ আবার খুলুন।",
                "F-Droid খুলুন",
            ) {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://f-droid.org/packages/com.termux/")))
            }
            return
        }
        if (checkSelfPermission(PERM_RUN_COMMAND) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(PERM_RUN_COMMAND), REQ_PERMISSION)
            return
        }
        launchTermux()
    }

    private fun launchTermux() {
        val script = try {
            assets.open("start-onestack.sh").bufferedReader().use { it.readText() }
        } catch (e: Exception) {
            showProblem("স্ক্রিপ্ট পাওয়া যায়নি", e.message ?: "", "আবার চেষ্টা করুন") { begin() }
            return
        }

        val intent = Intent("com.termux.RUN_COMMAND").apply {
            setClassName(TERMUX_PKG, "com.termux.app.RunCommandService")
            putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
            putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-c", script))
            putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
            putExtra("com.termux.RUN_COMMAND_BACKGROUND", false)
            putExtra("com.termux.RUN_COMMAND_SESSION_ACTION", if (OPEN_TERMUX_ON_START) "0" else "2")
        }

        try {
            startForegroundService(intent)
        } catch (e: Exception) {
            showProblem(
                "Termux চালু করা যায়নি",
                (e.message ?: e.javaClass.simpleName) + "\n\n" + SETUP_HINT,
                "আবার চেষ্টা করুন",
            ) { begin() }
            return
        }

        waitStartedAt = System.currentTimeMillis()
        setStatus("Termux-এ কমান্ড চলছে…", spin = true)
        ui.removeCallbacks(pollTask)
        ui.postDelayed(pollTask, POLL_MS)
    }

    private val pollTask = object : Runnable {
        override fun run() {
            if (destroyed || showing) return
            val self = this
            thread {
                val up = ping()
                ui.post {
                    if (destroyed || showing) return@post
                    if (up) {
                        showDashboard()
                    } else {
                        updateWaiting()
                        ui.postDelayed(self, POLL_MS)
                    }
                }
            }
        }
    }

    private fun updateWaiting() {
        val sec = ((System.currentTimeMillis() - waitStartedAt) / 1000).toInt()
        setStatus(
            "সার্ভার চালু হচ্ছে… %d:%02d\nপ্রথমবার ১০–২০ মিনিট লাগতে পারে, পরেরবার কয়েক সেকেন্ড।".format(sec / 60, sec % 60),
            spin = true,
        )
        if (sec >= 25) {
            hintView.text = SETUP_HINT
            hintView.visibility = View.VISIBLE
        }
    }

    private fun showDashboard() {
        if (showing) return
        showing = true
        ui.removeCallbacks(pollTask)
        splash.visibility = View.GONE
        web.visibility = View.VISIBLE
        web.loadUrl(SERVER_URL)
    }

    private fun showSplash() {
        showing = false
        web.visibility = View.GONE
        splash.visibility = View.VISIBLE
        hintView.visibility = View.GONE
        btnRetry.visibility = View.GONE
    }

    // ---------------------------------------------------------------- helpers

    private fun ping(): Boolean = try {
        val c = URL("$SERVER_URL/").openConnection() as HttpURLConnection
        c.connectTimeout = 1500
        c.readTimeout = 5000
        c.instanceFollowRedirects = false
        val code = c.responseCode
        c.disconnect()
        code in 100..599
    } catch (e: Exception) {
        false
    }

    private fun isTermuxInstalled(): Boolean = try {
        packageManager.getPackageInfo(TERMUX_PKG, 0)
        true
    } catch (e: PackageManager.NameNotFoundException) {
        false
    }

    private fun openTermux() {
        val i = packageManager.getLaunchIntentForPackage(TERMUX_PKG)
        if (i != null) startActivity(i)
    }

    private fun setStatus(text: String, spin: Boolean) {
        statusView.text = text
        spinner.visibility = if (spin) View.VISIBLE else View.GONE
    }

    private fun showProblem(title: String, detail: String, actionLabel: String, action: () -> Unit) {
        showSplash()
        setStatus("$title\n\n$detail", spin = false)
        btnRetry.text = actionLabel
        btnRetry.setOnClickListener { action() }
        btnRetry.visibility = View.VISIBLE
    }

    private fun buildUi() {
        val root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#0B1220"))

        web = WebView(this).apply {
            visibility = View.GONE
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            webViewClient = object : WebViewClient() {
                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    // The local server went away: go back to the launcher screen and start it again.
                    if (request.isForMainFrame && request.url.toString().startsWith(SERVER_URL)) {
                        ui.post { if (!destroyed) begin() }
                    }
                }
            }
        }
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))

        splash = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(28), dp(28), dp(28))
        }

        val title = TextView(this).apply {
            text = "OneStack Orbit"
            setTextColor(Color.WHITE)
            textSize = 26f
            setTypeface(typeface, Typeface.BOLD)
            gravity = Gravity.CENTER
        }
        spinner = ProgressBar(this).apply { isIndeterminate = true }
        statusView = TextView(this).apply {
            setTextColor(Color.parseColor("#CBD5E1"))
            textSize = 16f
            gravity = Gravity.CENTER
        }
        hintView = TextView(this).apply {
            setTextColor(Color.parseColor("#94A3B8"))
            textSize = 13f
            typeface = Typeface.MONOSPACE
            setTextIsSelectable(true)
            visibility = View.GONE
        }
        btnTermux = Button(this).apply {
            text = "Termux খুলুন (লগ দেখুন)"
            setOnClickListener { openTermux() }
        }
        btnRetry = Button(this).apply {
            text = "আবার চেষ্টা করুন"
            visibility = View.GONE
            setOnClickListener { begin() }
        }

        fun lp(top: Int) = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
        ).apply { topMargin = dp(top); gravity = Gravity.CENTER_HORIZONTAL }

        splash.addView(title, lp(0))
        splash.addView(spinner, lp(24))
        splash.addView(statusView, lp(20))
        splash.addView(hintView, lp(20))
        splash.addView(btnRetry, lp(24))
        splash.addView(btnTermux, lp(8))

        root.addView(splash, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(root)
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()
}
