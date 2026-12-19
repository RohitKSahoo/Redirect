package com.redirect.settings

import android.graphics.ImageDecoder
import android.graphics.drawable.AnimatedImageDrawable
import android.os.Build
import android.widget.ImageView
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext

class AnimatedGifViewManager : SimpleViewManager<ImageView>() {
    override fun getName(): String = "AnimatedGifView"

    override fun createViewInstance(reactContext: ThemedReactContext): ImageView {
        val imageView = ImageView(reactContext).apply {
            scaleType = ImageView.ScaleType.FIT_CENTER
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                val source = ImageDecoder.createSource(
                    reactContext.resources,
                    R.raw.redirect_animated
                )
                val drawable = ImageDecoder.decodeDrawable(source)
                imageView.setImageDrawable(drawable)
                if (drawable is AnimatedImageDrawable) {
                    drawable.repeatCount = AnimatedImageDrawable.REPEAT_INFINITE
                    drawable.start()
                }
            } catch (_: Exception) {
                imageView.setImageResource(R.drawable.ic_launcher_foreground)
            }
        } else {
            imageView.setImageResource(R.drawable.ic_launcher_foreground)
        }

        return imageView
    }
}
