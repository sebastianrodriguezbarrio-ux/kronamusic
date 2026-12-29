package com.kronamusic.app;

import android.Manifest;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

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
    private OutputStream backingOut;
    private boolean backingReady = false;
    private final ExecutorService fxWorker = Executors.newSingleThreadExecutor();
    private KronaTrackFx trackFx;
    private long nativeFx;
    private int fxToken;
    // Toma en curso dentro del motor C++ (Oboe); si no está disponible se usa el motor en Java.
    private volatile boolean nativeTake = false;
    private Thread takeMeter;
    private static final String[] NATIVE_SOURCES = {
        "UNPROCESSED (sin filtro)", "VOICE_RECOGNITION (limpio)", "MIC (estandar)", "CAMCORDER (video)"
    };

    private void freeNativeFx() {
        if (nativeFx != 0) { KronaNative.fxDestroy(nativeFx); nativeFx = 0; }
    }

    /** Nivel y tiempo de la toma C++, con los mismos eventos que emite el motor en Java. */
    private void startTakeMeter() {
        takeMeter = new Thread(() -> {
            boolean warned = false;
            while (nativeTake) {
                try {
                    double[] m = KronaNative.takeMeter();
                    if (m != null && m.length >= 3) {
                        JSObject level = new JSObject(); level.put("level", m[0]); notifyListeners("level", level);
                        JSObject elapsed = new JSObject(); elapsed.put("elapsedMs", (long) m[1]); notifyListeners("elapsed", elapsed);
                        if (m[2] > 0 && !warned) {
                            warned = true;
                            JSObject error = new JSObject(); error.put("message", "El microfono dejo de responder.");
                            notifyListeners("error", error);
                        }
                    }
                    Thread.sleep(60);
                } catch (Throwable stop) {
                    return;
                }
            }
        }, "krona-take-meter");
        takeMeter.setDaemon(true);
        takeMeter.start();
    }

    private KronaAudioEngine.TakeInfo stopNativeTake() {
        nativeTake = false;
        if (takeMeter != null) { takeMeter.interrupt(); takeMeter = null; }
        KronaAudioEngine.TakeInfo info = new KronaAudioEngine.TakeInfo();
        double[] r = KronaNative.takeStop();
        if (r != null && r.length >= 4) {
            info.dataBytes = (long) r[0];
            info.latencyMs = r[1];
            info.measured = r[2] > 0;
            int source = (int) r[3];
            info.source = "C++ · " + (source >= 0 && source < NATIVE_SOURCES.length ? NATIVE_SOURCES[source] : "");
        }
        return info;
    }

    private File backingFile() { return new File(studioDir(), "take_backing.pcm"); }
    private File takeFile() { return new File(studioDir(), "take_raw.wav"); }

    private void closeBacking() {
        if (backingOut != null) {
            try { backingOut.close(); } catch (IOException ignored) {}
            backingOut = null;
        }
    }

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
        if (nativeTake || eng.isRecording() || eng.isPlaying() || eng.isExporting()) {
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
        if (nativeTake || eng.isRecording() || eng.isPlaying() || eng.isExporting()) {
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
        if (nativeTake || eng.isRecording() || eng.isPlaying() || eng.isExporting()) {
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

    // Float stereo chunks: one processor per serialized job, never on the UI/audio thread.
    @PluginMethod
    public void fxCapabilities(PluginCall call) {
        JSObject res = new JSObject(); res.put("version", 1);
        res.put("engine", KronaNative.AVAILABLE ? "cpp" : "java");
        // Pista completa (K-Tune, efectos, Wide y Space) solo con el motor C++; sin él la pantalla conserva los suyos.
        res.put("job", KronaNative.AVAILABLE ? 1 : 0);
        res.put("nvoid", KronaNative.AVAILABLE ? 1 : 0);
        // La toma acepta el micrófono elegido (estándar, video o sin filtro) en los dos motores.
        res.put("mic", 1); call.resolve(res);
    }

    @PluginMethod
    public void fxBegin(PluginCall call) {
        fxWorker.execute(() -> {
            try {
                KronaTrackFx.Settings s = new KronaTrackFx.Settings();
                s.gate = call.getDouble("gate", 0.0); s.saturation = call.getDouble("saturation", 0.0);
                s.phone = call.getDouble("phone", 0.0); s.deess = call.getDouble("deess", 0.0);
                s.low = call.getDouble("low", 0.0); s.mid = call.getDouble("mid", 0.0); s.high = call.getDouble("high", 0.0);
                s.comp = call.getDouble("comp", 0.0); s.limit = call.getDouble("limit", 0.0);
                s.delayTime = call.getDouble("delayTime", .25); s.delayFeedback = call.getDouble("delayFeedback", .25);
                s.delayMix = call.getDouble("delayMix", 0.0);
                int rate = call.getInt("sampleRate", 44100);
                freeNativeFx();
                trackFx = null;
                if (KronaNative.AVAILABLE) {
                    nativeFx = KronaNative.fxCreate(rate, new double[] {
                        s.gate, s.saturation, s.phone, s.deess, s.low, s.mid, s.high, s.comp, s.limit,
                        s.delayTime, s.delayFeedback, s.delayMix });
                }
                // Sin motor C++ (o si no pudo prepararse) los mismos efectos corren en Java.
                if (nativeFx == 0) trackFx = new KronaTrackFx(rate, s);
                JSObject res = new JSObject(); res.put("token", ++fxToken); call.resolve(res);
            } catch (Throwable e) { trackFx = null; freeNativeFx(); call.reject("No se pudieron preparar los efectos."); }
        });
    }

    @PluginMethod
    public void fxProcess(PluginCall call) {
        fxWorker.execute(() -> {
            try {
                if ((trackFx == null && nativeFx == 0) || call.getInt("token", -1) != fxToken) throw new IOException("Sesión vencida.");
                String data = call.getString("data");
                if (data == null || data.length() > 524288) throw new IOException("Bloque inválido.");
                byte[] raw = Base64.decode(data, Base64.DEFAULT);
                if (raw.length % 8 != 0) throw new IOException("Audio estéreo incompleto.");
                ByteBuffer bytes = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN);
                float[] samples = new float[raw.length / 4];
                bytes.asFloatBuffer().get(samples);
                if (nativeFx != 0) {
                    if (!KronaNative.fxProcess(nativeFx, samples)) throw new IOException("Bloque rechazado.");
                } else {
                    trackFx.process(samples);
                }
                bytes.asFloatBuffer().put(samples);
                JSObject res = new JSObject(); res.put("data", Base64.encodeToString(raw, Base64.NO_WRAP)); call.resolve(res);
            } catch (Throwable e) { call.reject("No se pudieron procesar los efectos."); }
        });
    }

    private static float[] floats(String data) throws IOException {
        if (data == null || data.length() > 524288) throw new IOException("Bloque inválido.");
        byte[] raw = Base64.decode(data, Base64.DEFAULT);
        if (raw.length % 4 != 0) throw new IOException("Audio incompleto.");
        float[] samples = new float[raw.length / 4];
        ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer().get(samples);
        return samples;
    }

    @PluginMethod
    public void jobBegin(PluginCall call) {
        fxWorker.execute(() -> {
            try {
                if (!KronaNative.AVAILABLE || !KronaNative.jobBegin(call.getInt("id", -1), call.getInt("sampleRate", 0), call.getInt("channels", 0), call.getInt("frames", 0)))
                    throw new IOException("Toma rechazada.");
                call.resolve();
            } catch (Throwable e) { call.reject("No se pudo preparar la pista."); }
        });
    }

    @PluginMethod
    public void jobAppend(PluginCall call) {
        fxWorker.execute(() -> {
            try {
                if (!KronaNative.AVAILABLE || !KronaNative.jobAppend(call.getInt("id", -1), floats(call.getString("data")))) throw new IOException("Bloque rechazado.");
                call.resolve();
            } catch (Throwable e) { call.reject("No se pudo enviar la pista."); }
        });
    }

    @PluginMethod
    public void jobRun(PluginCall call) {
        fxWorker.execute(() -> {
            try {
                if (!KronaNative.AVAILABLE) throw new IOException("Sin motor.");
                com.getcapacitor.JSArray list = call.getArray("params");
                if (list == null) throw new IOException("Sin ajustes.");
                double[] params = new double[list.length()];
                for (int i = 0; i < params.length; i++) params[i] = list.getDouble(i);
                long frames = KronaNative.jobRun(call.getInt("id", -1), call.getInt("sampleRate", 0), call.getInt("channels", 0), call.getInt("frames", 0), params);
                if (frames < -1) throw new IOException("Pista rechazada.");
                JSObject res = new JSObject(); res.put("frames", frames); call.resolve(res);
            } catch (Throwable e) { call.reject("No se pudo procesar la pista."); }
        });
    }

    @PluginMethod
    public void jobRead(PluginCall call) {
        fxWorker.execute(() -> {
            try {
                int frames = call.getInt("frames", 0);
                if (!KronaNative.AVAILABLE || frames <= 0 || frames > 32768) throw new IOException("Bloque inválido.");
                float[] samples = new float[frames * 2];
                if (!KronaNative.jobRead(call.getInt("id", -1), call.getInt("offset", -1), samples)) throw new IOException("Bloque rechazado.");
                ByteBuffer bytes = ByteBuffer.allocate(samples.length * 4).order(ByteOrder.LITTLE_ENDIAN);
                bytes.asFloatBuffer().put(samples);
                JSObject res = new JSObject(); res.put("data", Base64.encodeToString(bytes.array(), Base64.NO_WRAP)); call.resolve(res);
            } catch (Throwable e) { call.reject("No se pudo leer la pista."); }
        });
    }

    @PluginMethod
    public void fxEnd(PluginCall call) {
        fxWorker.execute(() -> {
            if (call.getInt("token", -1) == fxToken) { trackFx = null; freeNativeFx(); }
            call.resolve();
        });
    }

    // ---- Tomas del estudio KRONA: la web envia la base y el motor graba con ella ----

    @PluginMethod
    public void backingBegin(PluginCall call) {
        closeBacking();
        backingReady = false;
        try {
            backingOut = new BufferedOutputStream(new FileOutputStream(backingFile()), 1 << 16);
            call.resolve();
        } catch (IOException e) {
            call.reject("No se pudo preparar la base: " + e.getMessage());
        }
    }

    @PluginMethod
    public void backingAppend(PluginCall call) {
        String data = call.getString("data");
        if (backingOut == null || data == null) {
            call.reject("La base no está abierta.");
            return;
        }
        try {
            backingOut.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo guardar la base: " + e.getMessage());
        }
    }

    @PluginMethod
    public void backingEnd(PluginCall call) {
        if (backingOut == null) {
            call.reject("La base no está abierta.");
            return;
        }
        try {
            backingOut.flush();
            closeBacking();
            backingReady = true;
            call.resolve();
        } catch (IOException e) {
            closeBacking();
            call.reject("No se pudo guardar la base: " + e.getMessage());
        }
    }

    @PluginMethod
    public void backingClear(PluginCall call) {
        closeBacking();
        backingReady = false;
        File f = backingFile();
        if (f.exists()) f.delete();
        call.resolve();
    }

    @PluginMethod
    public void startTake(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "takePermissionCallback");
            return;
        }
        beginTake(call);
    }

    @PermissionCallback
    private void takePermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            beginTake(call);
        } else {
            call.reject("Permiso de micrófono denegado.", "MIC_DENIED");
        }
    }

    private void beginTake(PluginCall call) {
        KronaAudioEngine eng = getEngine();
        if (nativeTake || eng.isRecording() || eng.isPlaying() || eng.isExporting()) {
            call.reject("El motor de audio está ocupado.");
            return;
        }
        int startMs = Math.max(0, call.getInt("startMs", 0));
        int bpm = Math.max(0, Math.min(300, call.getInt("bpm", 0)));
        // Micrófono elegido por el artista para este teléfono: 0 estándar, 1 video, 2 sin filtro.
        int mic = Math.max(0, Math.min(2, call.getInt("mic", 0)));
        boolean useBacking = call.getBoolean("useBacking", false) && backingReady && backingFile().exists();
        File out = takeFile();
        if (out.exists()) out.delete();
        if (KronaNative.AVAILABLE) {
            boolean started = false;
            try {
                started = KronaNative.takeStart(useBacking ? backingFile().getAbsolutePath() : "", 2, startMs, bpm, out.getAbsolutePath(), mic);
            } catch (Throwable ignored) {
                // Cualquier fallo del motor C++ deja la toma en manos del motor en Java.
            }
            if (started) {
                nativeTake = true;
                startTakeMeter();
                call.resolve();
                return;
            }
            if (out.exists()) out.delete();
        }
        if (!eng.startTake(useBacking ? backingFile() : null, 2, startMs, bpm, out, mic)) {
            call.reject("No se pudo iniciar la grabación.");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void stopTake(PluginCall call) {
        KronaAudioEngine.TakeInfo info = nativeTake ? stopNativeTake() : getEngine().stopTake();
        JSObject res = new JSObject();
        res.put("bytes", info.dataBytes);
        res.put("latencyMs", info.latencyMs);
        res.put("measured", info.measured);
        res.put("source", info.source);
        call.resolve(res);
    }

    @PluginMethod
    public void readTake(PluginCall call) {
        int offset = Math.max(0, call.getInt("offset", 0));
        int length = Math.max(0, Math.min(1 << 20, call.getInt("length", 393216)));
        File f = takeFile();
        RandomAccessFile raf = null;
        try {
            raf = new RandomAccessFile(f, "r");
            long available = raf.length() - 44L - offset;
            int size = (int) Math.max(0L, Math.min((long) length, available));
            byte[] buf = new byte[size];
            if (size > 0) {
                raf.seek(44L + offset);
                raf.readFully(buf);
            }
            JSObject res = new JSObject();
            res.put("data", Base64.encodeToString(buf, Base64.NO_WRAP));
            res.put("bytes", size);
            call.resolve(res);
        } catch (IOException e) {
            call.reject("No se pudo leer la toma: " + e.getMessage());
        } finally {
            if (raf != null) try { raf.close(); } catch (IOException ignored) {}
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        KronaAudioEngine eng = getEngine();
        JSObject res = new JSObject();
        res.put("recording", nativeTake || eng.isRecording());
        res.put("engine", KronaNative.AVAILABLE ? "cpp" : "java");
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
        if (nativeTake) stopNativeTake();
        closeBacking();
        // El procesador C++ se libera en su propio hilo, después del bloque que esté en curso.
        fxWorker.execute(() -> { trackFx = null; freeNativeFx(); if (KronaNative.AVAILABLE) KronaNative.jobClear(); });
        fxWorker.shutdown();
        super.handleOnDestroy();
    }
}
