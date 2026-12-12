package com.exameow.screenrecord

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.StyleSpan
import android.util.DisplayMetrics
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.max
import kotlin.math.min

@SuppressLint("ClickableViewAccessibility", "SetTextI18n")
class OverlayController(
  private val activity: Activity,
  private val listener: Listener,
) {
  interface Listener {
    fun onBeginClicked()
    fun onAdjustClicked()
    fun onExitClicked()
  }

  private val wm = activity.getSystemService(Activity.WINDOW_SERVICE) as WindowManager
  private val mainHandler = Handler(Looper.getMainLooper())
  private val screenW: Int
  private val screenH: Int

  private var frameParams: WindowManager.LayoutParams? = null
  private var frameContainer: FrameLayout? = null
  private var frameVisible = true

  private var answerParams: WindowManager.LayoutParams? = null
  private var answerRoot: LinearLayout? = null
  private lateinit var pausedChip: TextView
  private lateinit var answerLabel: TextView
  private lateinit var stemLabel: TextView
  private lateinit var optionsLabel: TextView
  private lateinit var bankLabel: TextView
  private lateinit var emptyLabel: TextView
  private lateinit var beginCardButton: TextView
  private lateinit var adjustButton: ImageButton
  private var everBegan = false
  private var currentDark = false
  private var titleView: TextView? = null
  private var gripView: View? = null

  private val accent get() = 0xFF0A84FF.toInt()
  private val textPrimary get() = if (currentDark) 0xFFE5E5EA.toInt() else 0xFF1C1C1E.toInt()
  private val textSecondary get() = if (currentDark) 0x99EBEBF5.toInt() else 0x993C3C43.toInt()
  private val fill get() = if (currentDark) 0x14EBEBF5.toInt() else 0x143C3C43.toInt()
  private val cardBgColor get() = if (currentDark) 0xFF1C1C1E.toInt() else 0xFFFFFFFF.toInt()
  private val gripColor get() = if (currentDark) 0x4DEBEBF5.toInt() else 0x4D3C3C43.toInt()
  private val iconButtonColor get() = if (currentDark) 0xFFE5E5EA.toInt() else TEXT_PRIMARY
  private val chipBgColor get() = if (currentDark) 0x33FF9500.toInt() else 0x1FFF9500
  private val chipTextColor get() = if (currentDark) 0xFFFFA500.toInt() else 0xFFFF9500.toInt()
  private val answerBgColor get() = if (currentDark) 0x330A84FF.toInt() else 0x1F0A84FF

  companion object {
    private const val ACCENT_CONST = 0xFF0A84FF.toInt()
    private const val TEXT_PRIMARY = 0xFF1C1C1E.toInt()
    private const val TEXT_SECONDARY = 0x993C3C43.toInt()
    private const val FILL = 0x143C3C43
    private const val DANGER = 0xFFFF3B30.toInt()
  }

  init {
    if (Build.VERSION.SDK_INT >= 30) {
      val b = wm.maximumWindowMetrics.bounds
      screenW = b.width()
      screenH = b.height()
    } else {
      val m = DisplayMetrics()
      @Suppress("DEPRECATION") wm.defaultDisplay.getRealMetrics(m)
      screenW = m.widthPixels
      screenH = m.heightPixels
    }
  }

  private fun dp(v: Float): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, activity.resources.displayMetrics).toInt()

  private fun overlayParams(w: Int, h: Int, x: Int, y: Int): WindowManager.LayoutParams {
    val p = WindowManager.LayoutParams(
      w, h,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
      android.graphics.PixelFormat.TRANSLUCENT,
    )
    p.gravity = Gravity.TOP or Gravity.START
    p.x = x
    p.y = y
    return p
  }

  fun showInitial() {
    mainHandler.post {
      try {
        showFrameOverlay()
      } catch (e: Exception) {
        android.util.Log.e("ScreenRecord", "showFrameOverlay failed", e)
      }
      try {
        showAnswerOverlay()
      } catch (e: Exception) {
        android.util.Log.e("ScreenRecord", "showAnswerOverlay failed", e)
      }
    }
  }

  fun markBegan() {
    everBegan = true
    mainHandler.post {
      if (::beginCardButton.isInitialized) {
        beginCardButton.visibility = View.GONE
      }
    }
  }

  @Suppress("UNUSED_PARAMETER")
  fun setAdjusting(adjusting: Boolean) {
    // No-op: the begin button now lives in the answer card, not the frame.
  }

  fun frameRect(): Rect? {
    val p = frameParams ?: return null
    return Rect(p.x, p.y, p.x + p.width, p.y + p.height)
  }

  fun hideFrame() {
    frameVisible = false
    mainHandler.post { frameContainer?.visibility = View.GONE }
  }

  fun showFrame() {
    frameVisible = true
    mainHandler.post { frameContainer?.visibility = View.VISIBLE }
  }

  fun removeAll() {
    mainHandler.post {
      frameContainer?.let {
        try { wm.removeView(it) } catch (_: Exception) {}
      }
      frameContainer = null
      frameParams = null
      answerRoot?.let {
        try { wm.removeView(it) } catch (_: Exception) {}
      }
      answerRoot = null
      answerParams = null
    }
  }

  // ==================== 录制框 ====================

  private inner class FrameBorderView : View(activity) {
    private val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.STROKE
      strokeWidth = dp(2.5f).toFloat()
    }
    private val outlinePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = 0x66000000
      style = Paint.Style.STROKE
      strokeWidth = dp(4.5f).toFloat()
    }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.FILL
    }
    private val gripStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = 0x66000000
      style = Paint.Style.STROKE
      strokeWidth = dp(1f).toFloat()
    }

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      val inset = dp(2.5f).toFloat()
      val rect = RectF(inset, inset, width - inset, height - inset)
      val radius = dp(14f).toFloat()
      canvas.drawRoundRect(rect, radius, radius, outlinePaint)
      canvas.drawRoundRect(rect, radius, radius, borderPaint)

      val dotR = dp(6f).toFloat()
      val gripInset = dp(4f).toFloat()
      val corners = arrayOf(
        gripInset to gripInset,
        width - gripInset to gripInset,
        gripInset to height - gripInset,
        width - gripInset to height - gripInset,
      )
      for ((cx, cy) in corners) {
        canvas.drawCircle(cx, cy, dotR, fillPaint)
        canvas.drawCircle(cx, cy, dotR, gripStroke)
      }

      val gripW = dp(28f).toFloat()
      val gripH = dp(4f).toFloat()
      val cx = width / 2f
      val cy = height / 2f
      val grips = arrayOf(
        RectF(cx - gripW / 2, gripInset + dotR, cx + gripW / 2, gripInset + dotR + gripH),
        RectF(cx - gripW / 2, height - gripInset - dotR - gripH, cx + gripW / 2, height - gripInset - dotR),
        RectF(gripInset + dotR, cy - gripW / 2, gripInset + dotR + gripH, cy + gripW / 2),
        RectF(width - gripInset - dotR - gripH, cy - gripW / 2, width - gripInset - dotR, cy + gripW / 2),
      )
      for (g in grips) {
        canvas.drawRoundRect(g, gripH, gripH, fillPaint)
        canvas.drawRoundRect(g, gripH, gripH, gripStroke)
      }
    }
  }

  private fun showFrameOverlay() {
    val w = (screenW * 0.82f).toInt()
    val h = (screenH * 0.30f).toInt()
    val p = overlayParams(w, h, (screenW - w) / 2, (screenH * 0.16f).toInt())
    frameParams = p

    val container = FrameLayout(activity)
    val border = FrameBorderView()
    container.addView(border, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

    val controls = LinearLayout(activity).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      addView(TextView(activity).apply {
        text = activity.getString(R.string.exameow_sr_frame_hint)
        setTextColor(Color.WHITE)
        textSize = 11f
        setPadding(dp(10f), dp(5f), dp(10f), dp(5f))
        background = GradientDrawable().apply {
          setColor(0x9E000000.toInt())
          cornerRadius = dp(14f).toFloat()
        }
      })
    }
    val cp = FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT)
    cp.gravity = Gravity.CENTER
    container.addView(controls, cp)

    border.setOnTouchListener(FrameTouchListener())
    frameContainer = container
    wm.addView(container, p)
  }

  private inner class FrameTouchListener : View.OnTouchListener {
    private var mode = 0 // 0=move, 1=n,2=s,4=w,8=e bitmask resize
    private var startRawX = 0f
    private var startRawY = 0f
    private var startX = 0
    private var startY = 0
    private var startW = 0
    private var startH = 0

    override fun onTouch(v: View, event: MotionEvent): Boolean {
      val p = frameParams ?: return false
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          val edge = dp(20f)
          val corner = dp(40f)
          val x = event.x
          val y = event.y
          mode = 0
          if (y < corner && x < corner) mode = 1 or 4
          else if (y < corner && x > v.width - corner) mode = 1 or 8
          else if (y > v.height - corner && x < corner) mode = 2 or 4
          else if (y > v.height - corner && x > v.width - corner) mode = 2 or 8
          else if (y < edge) mode = 1
          else if (y > v.height - edge) mode = 2
          else if (x < edge) mode = 4
          else if (x > v.width - edge) mode = 8
          startRawX = event.rawX
          startRawY = event.rawY
          startX = p.x
          startY = p.y
          startW = p.width
          startH = p.height
          return true
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = (event.rawX - startRawX).toInt()
          val dy = (event.rawY - startRawY).toInt()
          val minW = dp(180f)
          val minH = dp(110f)
          if (mode == 0) {
            p.x = (startX + dx).coerceIn(-startW / 2, screenW - startW / 2)
            p.y = (startY + dy).coerceIn(0, screenH - dp(48f))
          } else {
            var newX = startX
            var newY = startY
            var newW = startW
            var newH = startH
            if (mode and 8 != 0) newW = max(minW, startW + dx)
            if (mode and 2 != 0) newH = max(minH, startH + dy)
            if (mode and 4 != 0) {
              newW = max(minW, startW - dx)
              newX = startX + startW - newW
            }
            if (mode and 1 != 0) {
              newH = max(minH, startH - dy)
              newY = startY + startH - newH
            }
            p.x = newX
            p.y = newY
            p.width = min(newW, screenW)
            p.height = min(newH, screenH)
          }
          frameContainer?.let { wm.updateViewLayout(it, p) }
          return true
        }
      }
      return false
    }
  }

  // ==================== 答案卡片 ====================

  private fun showAnswerOverlay() {
    val width = min(dp(200f), screenW - dp(10f))
    val p = overlayParams(width, WRAP_CONTENT, screenW - width - dp(6f), (screenH * 0.5f).toInt())
    answerParams = p

    val cardBg = GradientDrawable().apply {
      setColor(cardBgColor)
      cornerRadius = dp(20f).toFloat()
    }

    val root = LinearLayout(activity).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(8f), dp(6f), dp(8f), dp(8f))
      background = cardBg
      elevation = dp(10f).toFloat()
    }

    gripView = View(activity).apply {
      background = GradientDrawable().apply {
        setColor(gripColor)
        cornerRadius = dp(2.5f).toFloat()
      }
    }
    val gripLp = LinearLayout.LayoutParams(dp(36f), dp(5f))
    gripLp.gravity = Gravity.CENTER_HORIZONTAL
    gripLp.bottomMargin = dp(4f)
    root.addView(gripView!!, gripLp)

    val header = LinearLayout(activity).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    titleView = TextView(activity).apply {
      text = activity.getString(R.string.exameow_sr_card_title)
      setTextColor(textPrimary)
      textSize = 10f
      typeface = android.graphics.Typeface.DEFAULT_BOLD
    }
    header.addView(titleView!!, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
    header.addView(iconButton(R.drawable.ic_adjust) { listener.onAdjustClicked() }.also { adjustButton = it })
    header.addView(iconButton(R.drawable.ic_close, DANGER) { listener.onExitClicked() })
    root.addView(header)

    beginCardButton = TextView(activity).apply {
      text = activity.getString(R.string.exameow_sr_begin)
      setTextColor(Color.WHITE)
      textSize = 11f
      typeface = android.graphics.Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(dp(14f), dp(10f), dp(14f), dp(10f))
      background = GradientDrawable().apply {
        setColor(accent)
        cornerRadius = dp(24f).toFloat()
      }
      setOnClickListener { listener.onBeginClicked() }
    }
    val beginLp = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
      topMargin = dp(8f)
      bottomMargin = dp(8f)
      leftMargin = dp(6f)
      rightMargin = dp(6f)
    }
    root.addView(beginCardButton, beginLp)

    pausedChip = TextView(activity).apply {
      text = activity.getString(R.string.exameow_sr_paused)
      setTextColor(chipTextColor)
      textSize = 10f
      typeface = android.graphics.Typeface.DEFAULT_BOLD
      setPadding(dp(8f), dp(3f), dp(8f), dp(3f))
      background = GradientDrawable().apply {
        setColor(chipBgColor)
        cornerRadius = dp(12f).toFloat()
      }
      visibility = View.GONE
    }
    val chipLp = LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT)
    chipLp.topMargin = dp(4f)
    root.addView(pausedChip, chipLp)

    answerLabel = TextView(activity).apply {
      setTextColor(accent)
      textSize = 15f
      typeface = android.graphics.Typeface.DEFAULT_BOLD
      setPadding(dp(8f), dp(5f), dp(8f), dp(5f))
      background = GradientDrawable().apply {
        setColor(answerBgColor)
        cornerRadius = dp(14f).toFloat()
      }
      visibility = View.GONE
    }
    val answerLp = LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT)
    answerLp.topMargin = dp(6f)
    root.addView(answerLabel, answerLp)

    stemLabel = TextView(activity).apply {
      setTextColor(textPrimary)
      textSize = 10f
      maxLines = 3
      ellipsize = android.text.TextUtils.TruncateAt.END
      visibility = View.GONE
    }
    val stemLp = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
    stemLp.topMargin = dp(4f)
    root.addView(stemLabel, stemLp)

    optionsLabel = TextView(activity).apply {
      setTextColor(textSecondary)
      textSize = 9f
      maxLines = 6
      ellipsize = android.text.TextUtils.TruncateAt.END
      visibility = View.GONE
    }
    val optLp = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
    optLp.topMargin = dp(4f)
    root.addView(optionsLabel, optLp)

    bankLabel = TextView(activity).apply {
      setTextColor(textSecondary)
      textSize = 8f
      visibility = View.GONE
    }
    val bankLp = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
    bankLp.topMargin = dp(3f)
    root.addView(bankLabel, bankLp)

    emptyLabel = TextView(activity).apply {
      text = activity.getString(R.string.exameow_sr_empty)
      setTextColor(textSecondary)
      textSize = 10f
      gravity = Gravity.CENTER
      setPadding(0, dp(8f), 0, dp(6f))
    }
    root.addView(emptyLabel)

    val dragListener = DragTouchListener { p }
    gripView!!.setOnTouchListener(dragListener)
    header.setOnTouchListener(dragListener)

    answerRoot = root
    wm.addView(root, p)
  }

  private fun iconButton(iconRes: Int, color: Int = iconButtonColor, onClick: () -> Unit): ImageButton {
    return ImageButton(activity).apply {
      setImageResource(iconRes)
      setColorFilter(color, android.graphics.PorterDuff.Mode.SRC_IN)
      scaleType = android.widget.ImageView.ScaleType.CENTER_INSIDE
      val padding = dp(4f)
      setPadding(padding, padding, padding, padding)
      val size = dp(24f)
      background = GradientDrawable().apply {
        setColor(fill)
        cornerRadius = size / 2f
      }
      layoutParams = LinearLayout.LayoutParams(size, size).apply {
        leftMargin = dp(4f)
      }
      setOnClickListener { onClick() }
    }
  }

  private inner class DragTouchListener(
    private val paramsProvider: () -> WindowManager.LayoutParams?,
  ) : View.OnTouchListener {
    private var startRawX = 0f
    private var startRawY = 0f
    private var startX = 0
    private var startY = 0

    override fun onTouch(v: View, event: MotionEvent): Boolean {
      val p = paramsProvider() ?: return false
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          startRawX = event.rawX
          startRawY = event.rawY
          startX = p.x
          startY = p.y
          return true
        }
        MotionEvent.ACTION_MOVE -> {
          p.x = (startX + (event.rawX - startRawX).toInt()).coerceIn(0, screenW - dp(48f))
          p.y = (startY + (event.rawY - startRawY).toInt()).coerceIn(0, screenH - dp(48f))
          answerRoot?.let { wm.updateViewLayout(it, p) }
          return true
        }
      }
      return false
    }
  }

  fun setDark(dark: Boolean) {
    if (dark == currentDark) return
    currentDark = dark
    mainHandler.post {
      applyTheme()
    }
  }

  private fun applyTheme() {
    if (answerRoot == null) return
    answerRoot!!.background = GradientDrawable().apply {
      setColor(cardBgColor)
      cornerRadius = dp(20f).toFloat()
    }
    titleView?.setTextColor(textPrimary)
    gripView?.background = GradientDrawable().apply {
      setColor(gripColor)
      cornerRadius = dp(2.5f).toFloat()
    }
    pausedChip.apply {
      setTextColor(chipTextColor)
      background = GradientDrawable().apply {
        setColor(chipBgColor)
        cornerRadius = dp(12f).toFloat()
      }
    }
    answerLabel.apply {
      setTextColor(accent)
      background = GradientDrawable().apply {
        setColor(answerBgColor)
        cornerRadius = dp(14f).toFloat()
      }
    }
    stemLabel.setTextColor(textPrimary)
    optionsLabel.setTextColor(textSecondary)
    bankLabel.setTextColor(textSecondary)
    emptyLabel.setTextColor(textSecondary)
    if (::adjustButton.isInitialized) {
      adjustButton.setColorFilter(iconButtonColor, android.graphics.PorterDuff.Mode.SRC_IN)
    }
  }

  fun updateAnswer(
    paused: Boolean,
    found: Boolean,
    answer: String,
    stem: String,
    options: List<String>,
    bankName: String,
  ) {
    mainHandler.post {
      if (answerRoot == null) return@post
      if (paused || !everBegan) {
        beginCardButton.visibility = View.VISIBLE
        beginCardButton.text = if (everBegan) {
          activity.getString(R.string.exameow_sr_resume)
        } else {
          activity.getString(R.string.exameow_sr_begin)
        }
        pausedChip.visibility = if (paused) View.VISIBLE else View.GONE
        emptyLabel.visibility = View.GONE
        answerLabel.visibility = View.GONE
        stemLabel.visibility = View.GONE
        optionsLabel.visibility = View.GONE
        bankLabel.visibility = View.GONE
        return@post
      }
      beginCardButton.visibility = View.GONE
      pausedChip.visibility = View.GONE
      if (!found) {
        emptyLabel.visibility = View.VISIBLE
        answerLabel.visibility = View.GONE
        stemLabel.visibility = View.GONE
        optionsLabel.visibility = View.GONE
        bankLabel.visibility = View.GONE
        return@post
      }

      emptyLabel.visibility = View.GONE
      answerLabel.visibility = View.VISIBLE
      answerLabel.text = activity.getString(R.string.exameow_sr_answer, answer)
      stemLabel.visibility = View.VISIBLE
      stemLabel.text = stem

      if (options.isNotEmpty()) {
        optionsLabel.visibility = View.VISIBLE
        val correctLetters = answer.uppercase().filter { it in 'A'..'H' }.toSet()
        val sb = StringBuilder()
        options.forEachIndexed { idx, opt ->
          if (idx > 0) sb.append('\n')
          sb.append(('A' + idx)).append(". ").append(opt)
        }
        val spannable = SpannableString(sb.toString())
        var lineStart = 0
        val lines = sb.toString().split('\n')
        for ((idx, line) in lines.withIndex()) {
          val end = lineStart + line.length
          val letter = 'A' + idx
          if (correctLetters.contains(letter)) {
            spannable.setSpan(
              ForegroundColorSpan(accent), lineStart, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE,
            )
            spannable.setSpan(
              StyleSpan(android.graphics.Typeface.BOLD), lineStart, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE,
            )
          }
          lineStart = end + 1
        }
        optionsLabel.text = spannable
      } else {
        optionsLabel.visibility = View.GONE
      }

      if (bankName.isNotEmpty()) {
        bankLabel.visibility = View.VISIBLE
        bankLabel.text = bankName
      } else {
        bankLabel.visibility = View.GONE
      }
    }
  }
}
