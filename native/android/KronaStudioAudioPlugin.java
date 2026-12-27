package com.kronamusic.app;

import android.Manifest;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.IOException;

@CapacitorPlugin(
    name = "KronaStudioAudio",
    permissions = {
        @Permission(
            alias = "microphone",
            strings = { Manifest.permission.RECORD_AUDIO }
        )
    }
)
public class KronaStudioAudioPlugin extends Plugin {
    private KronaAudioEngine engine;
    private final File[] rawVocalFiles = new File[KronaAudioEngine.MAX_VOCAL_TRACKS];
    private final File[] workingVocalFiles = new File[KronaAudioEngine.MAX_VOCAL_TRACKS];
    private int pendingRecordTrack = -1;

    private File studioDir() {
        File dir = new File(getContext().getFilesDir(), "krona_studio");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private KronaAudioEngine getEngine() {
        if (engine == null) {
            engine = new KronaAudioEngine(new KronaAudioEngine.Listener() {
                @Override
                public void onLevel(float level) {
                    JSObject data = new JSObject();
                    data.put("level", level);
                    notifyListeners("level", data);
                }

                @Override
                public void onElapsedMs(long elapsedMs) {
                    JSObject data = new JSObject();
                    data.put("elapsedMs", elapsedMs);
                    notifyListeners("elapsed", data);
                }

                @Override
                public void onStatus(String message) {
                    JSObject data = new JSObject();
                    data.put("message", message);
                    notifyListeners("status", data);
                }

                @Override
                public void onPlaybackFinished() {
                    notifyListeners("playbackFinished", new JSObject());
                }

                @Override
                public void onError(String message) {
                    JSObject data = new JSObject();
                    data.put("message", message);
                    notifyListeners("error", data);
                }
            });
        }
        return engine;
    }

    private int clampTrack(int index) {
        if (index < 0) return 0;
        if (index >= KronaAudioEngine.MAX_VOCAL_TRACKS) {
            return KronaAudioEngine.MAX_VOCAL_TRACKS - 1;
        }
        return index;
    }

    private void emitProgress(String task, int percent) {
        JSObject data = new JSObject();
        data.put("task", task);
        data.put("percent", percent);
        notifyListeners("progress", data);
    }

    @PluginMethod
    public void loadBeat(PluginCall call) {
        String uriStr = call.getString("uri");
        if (uriStr == null || uriStr.isEmpty()) {
            call.reject("Falta la ruta del beat.");
            return;
        }
        final Uri uri = Uri.parse(uriStr);
        final File outWav = new File(studioDir(), "beat_44k.wav");

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    KronaBeatDecoder.decodeToWav(getContext(), uri, outWav);
                    getEngine().setBeatFile(outWav);
                    JSObject res = new JSObject();
                    res.put("path", outWav.getAbsolutePath());
                    res.put("hasBeat", true);
                    call.resolve(res);
                } catch (IOException e) {
                    call.reject("Error cargando el beat: " + e.getMessage());
                }
            }
        }).start();
    }

    @PluginMethod
    public void clearBeat(PluginCall call) {
        getEngine().setBeatFile(null);
        File beat = new File(studioDir(), "beat_44k.wav");
        if (beat.exists()) beat.delete();
        JSObject res = new JSObject();
        res.put("hasBeat", false);
        call.resolve(res);
    }

    @PluginMethod
    public void setBeatVolume(PluginCall call) {
        Double volume = call.getDouble("volume", 0.75);
        getEngine().setBeatVolume(volume.floatValue());
        call.resolve();
    }

    @PluginMethod
    public void setVocalOffsetMs(PluginCall call) {
        Integer offsetMs = call.getInt("offsetMs", 0);
        getEngine().setVocalOffsetMs(offsetMs);
        call.resolve();
    }

    @PluginMethod
    public void setTrackVolume(PluginCall call) {
        int track = clampTrack(call.getInt("trackIndex", 0));
        Double volume = call.getDouble("volume", 1.0);
        getEngine().setVocalVolume(track, volume.floatValue());
        call.resolve();
    }

    @PluginMethod
    public void setTrackMuted(PluginCall call) {
        int track = clampTrack(call.getInt("trackIndex", 0));
        Boolean muted = call.getBoolean("muted", false);
        getEngine().setVocalMuted(track, muted);
        call.resolve();
    }

    @PluginMethod
    public void clearTrack(PluginCall call) {
        int track = clampTrack(call.getInt("trackIndex", 0));
        getEngine().clearVocalTrack(track);
        rawVocalFiles[track] = null;
        workingVocalFiles[track] = null;
        call.resolve();
    }

    @PluginMethod
    public void startRecording(PluginCall call) {
        int track = clampTrack(call.getInt("trackIndex", 0));
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            pendingRecordTrack = track;
            requestPermissionForAlias("microphone", call, "micPermissionCallback");
            return;
        }
        beginRecording(call, track);
    }

    @PermissionCallback
    private void micPermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            int track = clampTrack(pendingRecordTrack >= 0 ? pendingRecordTrack : 0);
            pendingRecordTrack = -1;
            beginRecording(call, track);
        } else {
            pendingRecordTrack = -1;
            call.reject("Permiso de micrófono denegado.");
        }
    }

    private void beginRecording(PluginCall call, int track) {
        KronaAudioEngine eng = getEngine();
        if (eng.isRecording() || eng.isPlaying() || eng.isExporting()) {
            call.reject("El motor de audio está ocupado.");
            return;
        }
        File outFile = new File(studioDir(), "voz_" + (track + 1) + "_raw.wav");
        rawVocalFiles[track] = outFile;
        workingVocalFiles[track] = outFile;
        eng.startRecording(track, outFile);

        JSObject res = new JSObject();
        res.put("trackIndex", track);
        res.put("path", outFile.getAbsolutePath());
        call.resolve(res);
    }

    @PluginMethod
    public void stopRecording(PluginCall call) {
        getEngine().stopRecording();
        call.resolve();
    }

    @PluginMethod
    public void startPlayback(PluginCall call) {
        KronaAudioEngine eng = getEngine();
        if (eng.isRecording() || eng.isPlaying() || eng.isExporting()) {
            call.reject("El motor de audio está ocupado.");
            return;
        }
        eng.startPlayback();
        call.resolve();
    }

    @PluginMethod
    public void stopPlayback(PluginCall call) {
        getEngine().stopPlayback();
        call.resolve();
    }

    @PluginMethod
    public void applyAutoTune(PluginCall call) {
        final int track = clampTrack(call.getInt("trackIndex", 0));
        final int rootNote = call.getInt("rootNote", 0);
        final int scaleType = call.getInt("scaleType", KronaAutoTune.SCALE_MINOR);
        final float strength = call.getDouble("strength", 0.8).floatValue();

        final File input = rawVocalFiles[track] != null
            ? rawVocalFiles[track]
            : getEngine().getVocalFile(track);
        if (input == null || !input.exists()) {
            call.reject("No hay toma de voz en esa pista.");
            return;
        }
        final File output = new File(studioDir(), "voz_" + (track + 1) + "_tuned.wav");

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    KronaAutoTune.Result result = KronaAutoTune.processFile(
                        input,
                        output,
                        rootNote,
                        scaleType,
                        strength,
                        new KronaAutoTune.ProgressCallback() {
                            @Override
                            public void onProgress(int percent) {
                                emitProgress("autotune", percent);
                            }
                        }
                    );
                    workingVocalFiles[track] = output;
                    getEngine().setVocalFile(track, output);
                    JSObject res = new JSObject();
                    res.put("trackIndex", track);
                    res.put("path", output.getAbsolutePath());
                    res.put("voicedFrames", result.voicedFrames);
                    res.put("totalFrames", result.totalFrames);
                    call.resolve(res);
                } catch (IOException e) {
                    call.reject("Error en AutoTune: " + e.getMessage());
                }
            }
        }).start();
    }

    @PluginMethod
    public void applyVocalFx(PluginCall call) {
        final int track = clampTrack(call.getInt("trackIndex", 0));
        final String mode = call.getString("preset", "clean");
        final int preset = "space".equalsIgnoreCase(mode)
            ? KronaVocalFx.SPACE
            : KronaVocalFx.CLEAN;

        final File input = workingVocalFiles[track] != null
            ? workingVocalFiles[track]
            : getEngine().getVocalFile(track);
        if (input == null || !input.exists()) {
            call.reject("No hay toma de voz en esa pista.");
            return;
        }
        final File output = new File(
            studioDir(),
            "voz_" + (track + 1) + "_fx_" + (preset == KronaVocalFx.SPACE ? "space" : "clean") + ".wav"
        );

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    KronaVocalFx.process(
                        input,
                        output,
                        preset,
                        new KronaVocalFx.ProgressCallback() {
                            @Override
                            public void onProgress(int percent) {
                                emitProgress("fx", percent);
                            }
                        }
                    );
                    getEngine().setVocalFile(track, output);
                    JSObject res = new JSObject();
                    res.put("trackIndex", track);
                    res.put("path", output.getAbsolutePath());
                    res.put("preset", preset == KronaVocalFx.SPACE ? "space" : "clean");
                    call.resolve(res);
                } catch (IOException e) {
                    call.reject("Error en efectos vocales: " + e.getMessage());
                }
            }
        }).start();
    }

    @PluginMethod
    public void revertTrackToOriginal(PluginCall call) {
        int track = clampTrack(call.getInt("trackIndex", 0));
        File raw = rawVocalFiles[track];
        if (raw == null || !raw.exists()) {
            call.reject("No hay toma original guardada.");
            return;
        }
        workingVocalFiles[track] = raw;
        getEngine().setVocalFile(track, raw);
        JSObject res = new JSObject();
        res.put("trackIndex", track);
        res.put("path", raw.getAbsolutePath());
        call.resolve(res);
    }

    @PluginMethod
    public void exportMix(PluginCall call) {
        KronaAudioEngine eng = getEngine();
        if (eng.isRecording() || eng.isPlaying() || eng.isExporting()) {
            call.reject("El motor de audio está ocupado.");
            return;
        }
        File outFile = new File(studioDir(), "krona_mix_export.wav");
        eng.exportMix(outFile, new KronaAudioEngine.ExportCallback() {
            @Override
            public void onDone(File outputFile) {
                JSObject res = new JSObject();
                res.put("path", outputFile.getAbsolutePath());
                res.put("sizeBytes", outputFile.length());
                call.resolve(res);
            }

            @Override
            public void onError(String message) {
                call.reject("Error exportando mezcla: " + message);
            }
        });
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        KronaAudioEngine eng = getEngine();
        JSObject res = new JSObject();
        res.put("recording", eng.isRecording());
        res.put("playing", eng.isPlaying());
        res.put("exporting", eng.isExporting());
        res.put("hasBeat", eng.hasBeat());
        res.put("vocalOffsetMs", eng.getVocalOffsetMs());
        res.put("activeSourceName", eng.getActiveSourceName());
        call.resolve(res);
    }

    @Override
    protected void handleOnDestroy() {
        if (engine != null) {
            engine.release();
        }
        super.handleOnDestroy();
    }
}
