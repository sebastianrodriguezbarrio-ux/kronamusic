package com.kronamusic.app;

import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.view.ViewGroup;
import android.view.MotionEvent;
import android.view.ViewConfiguration;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdLoader;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.nativead.MediaView;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdOptions;
import com.google.android.gms.ads.nativead.NativeAdView;
import com.google.android.ump.UserMessagingPlatform;
import java.util.HashMap;
import java.util.Map;

/** SDK-native assets only: Google owns impressions, clicks and AdChoices. */
@CapacitorPlugin(name = "KronaNativeFeed")
public class KronaNativeFeedPlugin extends Plugin {
    private final Map<String, Slot> slots = new HashMap<>();
    private static class Slot {
        NativeAd ad;
        NativeAdView adView;
        FrameLayout view;
    }
    private int dp(double value) { return (int) Math.round(value * getContext().getResources().getDisplayMetrics().density); }
    private TextView text(String value, int size, int color) {
        TextView v = new TextView(getContext()); v.setText(value); v.setTextSize(size); v.setTextColor(color); return v;
    }
    private void remove(String id) {
        Slot slot = slots.remove(id);
        if (slot == null) return;
        if (slot.view != null && slot.view.getParent() instanceof ViewGroup) {
            ((ViewGroup) slot.view.getParent()).removeView(slot.view);
        }
        if (slot.adView != null) slot.adView.destroy();
        if (slot.ad != null) slot.ad.destroy();
    }
    private FrameLayout makeView(NativeAd ad, Slot slot) {
        FrameLayout wrapper = new FrameLayout(getContext()) {
            float startY;
            MotionEvent down;
            boolean scrolling;
            @Override public boolean onInterceptTouchEvent(MotionEvent event) {
                if (event.getActionMasked() == MotionEvent.ACTION_DOWN) {
                    startY = event.getY(); scrolling = false;
                    if (down != null) down.recycle(); down = MotionEvent.obtain(event);
                }
                if (event.getActionMasked() == MotionEvent.ACTION_MOVE && Math.abs(event.getY() - startY) > ViewConfiguration.get(getContext()).getScaledTouchSlop()) {
                    if (!scrolling && down != null) forward(down);
                    scrolling = true;
                }
                return scrolling || super.onInterceptTouchEvent(event);
            }
            private void forward(MotionEvent event) {
                MotionEvent copy = MotionEvent.obtain(event);
                int[] here = new int[2], web = new int[2];
                getLocationOnScreen(here); getBridge().getWebView().getLocationOnScreen(web);
                copy.offsetLocation(here[0] - web[0], here[1] - web[1]);
                getBridge().getWebView().dispatchTouchEvent(copy); copy.recycle();
            }
            @Override public boolean onTouchEvent(MotionEvent event) {
                if (!scrolling) return super.onTouchEvent(event);
                forward(event);
                if (event.getActionMasked() == MotionEvent.ACTION_UP || event.getActionMasked() == MotionEvent.ACTION_CANCEL) {
                    scrolling = false; if (down != null) { down.recycle(); down = null; }
                }
                return true;
            }
        };
        NativeAdView view = new NativeAdView(getContext());
        GradientDrawable background = new GradientDrawable(); background.setColor(Color.rgb(20,20,20)); background.setCornerRadius(dp(16)); view.setBackground(background);
        LinearLayout content = new LinearLayout(getContext()); content.setOrientation(LinearLayout.VERTICAL); content.setPadding(dp(16), dp(12), dp(16), dp(12));
        view.addView(content, new FrameLayout.LayoutParams(-1,-1));
        TextView label = text("PUBLICIDAD", 10, Color.LTGRAY); content.addView(label, new LinearLayout.LayoutParams(-1,dp(24)));
        LinearLayout heading = new LinearLayout(getContext()); heading.setOrientation(LinearLayout.HORIZONTAL);
        if (ad.getIcon() != null) {
            ImageView icon = new ImageView(getContext()); icon.setImageDrawable(ad.getIcon().getDrawable()); heading.addView(icon,new LinearLayout.LayoutParams(dp(40),dp(40))); view.setIconView(icon);
        }
        TextView title = text(ad.getHeadline(),16,Color.WHITE); title.setTypeface(null,Typeface.BOLD); title.setMaxLines(2); title.setPadding(dp(8),0,dp(24),0);
        heading.addView(title,new LinearLayout.LayoutParams(0,dp(44),1)); view.setHeadlineView(title); content.addView(heading);
        MediaView media = new MediaView(getContext()); content.addView(media,new LinearLayout.LayoutParams(-1,dp(160))); view.setMediaView(media); media.setMediaContent(ad.getMediaContent());
        if (ad.getBody() != null) { TextView body = text(ad.getBody(),12,Color.LTGRAY); body.setMaxLines(2); content.addView(body,new LinearLayout.LayoutParams(-1,dp(40))); view.setBodyView(body); }
        if (ad.getCallToAction() != null) {
            Button cta = new Button(getContext()); cta.setText(ad.getCallToAction()); cta.setTextColor(Color.BLACK); cta.setBackgroundColor(Color.rgb(184,255,0)); content.addView(cta,new LinearLayout.LayoutParams(-1,dp(44))); view.setCallToActionView(cta);
        }
        view.setNativeAd(ad);
        slot.adView = view;
        wrapper.addView(view, new FrameLayout.LayoutParams(-1,-1));
        wrapper.setVisibility(View.GONE);
        return wrapper;
    }
    @PluginMethod public void load(PluginCall call) {
        String id = call.getString("id");
        if (id == null || id.length() > 100) { call.reject("Invalid slot"); return; }
        getActivity().runOnUiThread(() -> {
            if (!UserMessagingPlatform.getConsentInformation(getContext()).canRequestAds()) { call.reject("Consent required"); return; }
            // Only one visible slot is retained. No unbounded cache or background impression.
            for (String previous : new java.util.ArrayList<>(slots.keySet())) remove(previous);
            Slot slot = new Slot(); slots.put(id,slot);
            boolean debug = (getContext().getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
            String unit = debug ? "ca-app-pub-3940256099942544/2247696110" : "ca-app-pub-1734479041134442/5313255906";
            new AdLoader.Builder(getContext(),unit).forNativeAd(ad -> {
                if (getActivity().isFinishing() || getActivity().isDestroyed() || slots.get(id) != slot) { ad.destroy(); call.reject("Slot disposed"); return; }
                slot.ad = ad; slot.view = makeView(ad, slot);
                ((ViewGroup)getBridge().getWebView().getParent()).addView(slot.view,new FrameLayout.LayoutParams(dp(300),dp(340)));
                call.resolve();
            }).withNativeAdOptions(new NativeAdOptions.Builder().setAdChoicesPlacement(NativeAdOptions.ADCHOICES_TOP_RIGHT).build()).withAdListener(new AdListener() {
                @Override public void onAdFailedToLoad(LoadAdError error) { if (slots.get(id) == slot) remove(id); call.reject("No native ad available"); }
            }).build().loadAd(new AdRequest.Builder().build());
        });
    }
    @PluginMethod public void position(PluginCall call) {
        String id = call.getString("id");
        getActivity().runOnUiThread(() -> {
            Slot slot = slots.get(id);
            if (slot != null && slot.view != null) {
                boolean visible = Boolean.TRUE.equals(call.getBoolean("visible",false));
                if (visible) {
                    int[] web = new int[2], parent = new int[2]; getBridge().getWebView().getLocationOnScreen(web); ((View)slot.view.getParent()).getLocationOnScreen(parent);
                    double width = call.getDouble("width",0.0), height = call.getDouble("height",0.0);
                    visible = width >= 250 && height >= 320 && width <= 1500 && height <= 1000;
                    ViewGroup.LayoutParams layout = slot.view.getLayoutParams(); layout.width = dp(width); layout.height = dp(height); slot.view.setLayoutParams(layout);
                    slot.view.setX(web[0]-parent[0]+dp(call.getDouble("x",0.0))); slot.view.setY(web[1]-parent[1]+dp(call.getDouble("y",0.0)));
                }
                slot.view.setVisibility(visible ? View.VISIBLE : View.GONE);
            }
            call.resolve();
        });
    }
    @PluginMethod public void destroy(PluginCall call) { String id = call.getString("id"); getActivity().runOnUiThread(() -> { remove(id); call.resolve(); }); }
    @Override protected void handleOnPause() { getActivity().runOnUiThread(() -> { for (Slot slot : slots.values()) if (slot.view != null) slot.view.setVisibility(View.GONE); }); }
    @Override protected void handleOnDestroy() { for (String id : new java.util.ArrayList<>(slots.keySet())) remove(id); }
}
