package com.kronamusic.app;

import android.annotation.SuppressLint;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioTimestamp;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Process;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;

/**
 * Motor nativo de audio de KRONA (sin interfaz).
 * 4 pistas de voz, overdub en vivo, alineacion y exportacion WAV.
 * Tomas del estudio KRONA: base estereo + metronomo + microfono, con medicion del desfase.
 */
public class KronaAudioEngine {

    public static final int SAMPLE_RATE = 44100;
    public static final int MAX_OFFSET_MS = 300;
    public static final int MAX_VOCAL_TRACKS = 4;
    private static final int WAV_HEADER_SIZE = 44;
    private static final int FADE_SAMPLES = (SAMPLE_RATE * 5) / 1000; // 5 ms
    private static final int MIX_CHUNK_BYTES = 2048;
    private static final int IO_BUFFER_BYTES = 1 << 16; // el disco se lee y escribe por bloques grandes
    private static final int TAKE_CHUNK_FRAMES = 1024;
    private static final long NO_TS = Long.MIN_VALUE;

    /** Resultado de una toma del estudio. */
    public static class TakeInfo {
        public long dataBytes;
        /** Milisegundos que la toma empieza antes de que la base se escuche. */
        public double latencyMs;
        public boolean measured;
        public String source = "";
    }

    public interface Listener {
        void onLevel(float level);
        void onElapsedMs(long elapsedMs);
        void onStatus(String message);
        void onPlaybackFinished();
        void onError(String message);
    }

    public interface ExportCallback {
        void onDone(File outputFile);
        void onError(String message);
    }

    private final Listener listener;
    private volatile boolean recording = false;
    private volatile boolean playing = false;
    private volatile boolean exporting = false;
    private volatile float beatVolume = 0.75f;
    private volatile int vocalOffsetMs = 0;

    private final File[] vocalFiles = new File[MAX_VOCAL_TRACKS];
    private final float[] vocalVolumes = new float[MAX_VOCAL_TRACKS];
    private final boolean[] vocalMuted = new boolean[MAX_VOCAL_TRACKS];

    private Thread recordThread;
    private Thread playThread;
    private Thread overdubThread;

    private File beatFile;
    private int activeTrackIndex = 0;
    private String activeSourceName = "";

    private volatile long lastTakeBytes = 0;
    private volatile long takeRecStartNs = NO_TS;
    private volatile long takePlayStartNs = NO_TS;
    private volatile long takeRecCallNs = NO_TS;
    private volatile long takePlayCallNs = NO_TS;
    private volatile boolean takeHadMonitor = false;

    public KronaAudioEngine(Listener listener) {
        this.listener = listener;
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            vocalVolumes[i] = 1.0f;
            vocalMuted[i] = false;
        }
    }

    public boolean isRecording() { return recording; }
    public boolean isPlaying() { return playing; }
    public boolean isExporting() { return exporting; }
    public File getBeatFile() { return beatFile; }
    public String getActiveSourceName() { return activeSourceName; }
    public int getVocalOffsetMs() { return vocalOffsetMs; }
    public int getActiveTrackIndex() { return activeTrackIndex; }

    public void setBeatFile(File file) {
        this.beatFile = file;
    }

    public void setBeatVolume(float volume) {
        this.beatVolume = clamp(volume, 0f, 1.5f);
    }

    public void setVocalOffsetMs(int offsetMs) {
        this.vocalOffsetMs = Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, offsetMs));
    }

    public void setVocalFile(int index, File file) {
        if (isValidTrack(index)) vocalFiles[index] = file;
    }

    public File getVocalFile(int index) {
        return isValidTrack(index) ? vocalFiles[index] : null;
    }

    public void setVocalVolume(int index, float volume) {
        if (isValidTrack(index)) vocalVolumes[index] = clamp(volume, 0f, 1.5f);
    }

    public float getVocalVolume(int index) {
        return isValidTrack(index) ? vocalVolumes[index] : 1.0f;
    }

    public void setVocalMuted(int index, boolean muted) {
        if (isValidTrack(index)) vocalMuted[index] = muted;
    }

    public boolean isVocalMuted(int index) {
        return isValidTrack(index) && vocalMuted[index];
    }

    public boolean hasBeat() {
        return isValidWav(beatFile);
    }

    public boolean hasVocal(int index) {
        return isValidTrack(index) && isValidWav(vocalFiles[index]);
    }

    public boolean hasAnyVocal() {
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            if (isValidWav(vocalFiles[i])) return true;
        }
        return false;
    }

    public boolean hasAnyActiveVocal() {
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            if (!vocalMuted[i] && isValidWav(vocalFiles[i])) return true;
        }
        return false;
    }

    public long getVocalDurationSecs(int index) {
        if (!hasVocal(index)) return 0;
        long dataBytes = vocalFiles[index].length() - WAV_HEADER_SIZE;
        return Math.max(0, (dataBytes / 2L) / SAMPLE_RATE);
    }

    public void clearVocalTrack(int index) {
        if (!isValidTrack(index)) return;
        File f = vocalFiles[index];
        if (f != null && f.exists()) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
        }
        vocalFiles[index] = null;
    }

    /**
     * Toma del estudio: suena la base (PCM 16-bit a 44.1 kHz, sin cabecera) desde startMs,
     * con metronomo opcional, y graba el microfono en outputFile (WAV mono).
     */
    public boolean startTake(final File backingPcm, final int channels, final long startMs,
                             final int bpm, final File outputFile, final int mic) {
        if (recording || playing || exporting || outputFile == null) return false;
        micMode = mic == 1 || mic == 2 ? mic : 0;
        final boolean hasBacking = backingPcm != null && backingPcm.exists() && backingPcm.length() > 0
            && (channels == 1 || channels == 2);
        final boolean withMonitor = hasBacking || bpm > 0;

        recording = true;
        lastTakeBytes = 0;
        takeRecStartNs = NO_TS;
        takePlayStartNs = NO_TS;
        takeRecCallNs = NO_TS;
        takePlayCallNs = NO_TS;
        takeHadMonitor = withMonitor;

        recordThread = new Thread(new Runnable() {
            @Override
            public void run() {
                runRecordLoop(-1, outputFile, withMonitor);
            }
        }, "krona-take-record");
        recordThread.start();

        if (withMonitor) {
            overdubThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    runBackingLoop(hasBacking ? backingPcm : null, channels, Math.max(0L, startMs), bpm);
                }
            }, "krona-take-backing");
            overdubThread.start();
        }
        return true;
    }

    public TakeInfo stopTake() {
        stopRecording();
        TakeInfo info = new TakeInfo();
        info.dataBytes = lastTakeBytes;
        info.source = activeSourceName;
        long rec = takeRecStartNs;
        long play = takePlayStartNs;
        if (!takeHadMonitor) return info;
        if (rec != NO_TS && play != NO_TS) {
            info.measured = true;
            info.latencyMs = (play - rec) / 1_000_000.0;
        } else if (takeRecCallNs != NO_TS && takePlayCallNs != NO_TS) {
            info.latencyMs = (takePlayCallNs - takeRecCallNs) / 1_000_000.0;
        }
        return info;
    }

    public void startRecording(final int trackIndex, final File outputFile) {
        if (recording || exporting || !isValidTrack(trackIndex)) return;
        stopPlayback();

        recording = true;
        activeTrackIndex = trackIndex;
        vocalFiles[trackIndex] = outputFile;

        final File beat = hasBeat() ? beatFile : null;
        final File[] monitorVocals = new File[MAX_VOCAL_TRACKS];
        final float[] monitorGains = new float[MAX_VOCAL_TRACKS];
        boolean hasMonitor = (beat != null);
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            if (i != trackIndex && !vocalMuted[i] && isValidWav(vocalFiles[i])) {
                monitorVocals[i] = vocalFiles[i];
                monitorGains[i] = vocalVolumes[i];
                hasMonitor = true;
            }
        }
        final float bGain = beatVolume;
        final int offsetMs = vocalOffsetMs;
        final boolean withMonitor = hasMonitor;

        if (withMonitor) {
            overdubThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    runOverdubMixLoop(beat, bGain, monitorVocals, monitorGains, offsetMs);
                }
            }, "krona-overdub-mix");
            overdubThread.start();
        }

        recordThread = new Thread(new Runnable() {
            @Override
            public void run() {
                runRecordLoop(trackIndex, outputFile, withMonitor);
            }
        }, "krona-record");
        recordThread.start();
    }

    public void stopRecording() {
        recording = false;
        joinThread(recordThread, 1500);
        recordThread = null;
        joinThread(overdubThread, 1000);
        overdubThread = null;
    }

    public void startPlayback() {
        if (exporting) return;
        if (!hasBeat() && !hasAnyActiveVocal()) {
            if (listener != null) listener.onError("No hay beat ni voces activas para reproducir.");
            return;
        }
        stopRecording();
        stopPlayback();
        playing = true;

        final File beat = hasBeat() ? beatFile : null;
        final File[] vocals = snapshotActiveVocals();

        playThread = new Thread(new Runnable() {
            @Override
            public void run() {
                runMixPlayLoop(beat, vocals);
            }
        }, "krona-mix-play");
        playThread.start();
    }

    public void stopPlayback() {
        playing = false;
        joinThread(playThread, 1000);
        playThread = null;
    }

    public void exportMix(final File outputFile, final ExportCallback callback) {
        if (exporting) return;
        if (!hasBeat() && !hasAnyActiveVocal()) {
            if (callback != null) callback.onError("No hay beat ni voces activas para exportar.");
            return;
        }
        stopRecording();
        stopPlayback();
        exporting = true;

        final File beat = hasBeat() ? beatFile : null;
        final float bGain = beatVolume;
        final File[] vocals = snapshotActiveVocals();
        final float[] vGains = new float[MAX_VOCAL_TRACKS];
        System.arraycopy(vocalVolumes, 0, vGains, 0, MAX_VOCAL_TRACKS);
        final int offsetMs = vocalOffsetMs;

        new Thread(new Runnable() {
            @Override
            public void run() {
                runExportMix(beat, bGain, vocals, vGains, offsetMs, outputFile, callback);
            }
        }, "krona-export-mix").start();
    }

    public void release() {
        stopRecording();
        stopPlayback();
    }

    private boolean isValidTrack(int index) {
        return index >= 0 && index < MAX_VOCAL_TRACKS;
    }

    private boolean isValidWav(File f) {
        return f != null && f.exists() && f.length() > WAV_HEADER_SIZE;
    }

    private File[] snapshotActiveVocals() {
        File[] list = new File[MAX_VOCAL_TRACKS];
        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            if (!vocalMuted[i] && isValidWav(vocalFiles[i])) {
                list[i] = vocalFiles[i];
            }
        }
        return list;
    }

    private float clamp(float v, float min, float max) {
        return Math.max(min, Math.min(max, v));
    }

    private void joinThread(Thread t, long timeoutMs) {
        if (t != null) {
            try {
                t.join(timeoutMs);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
    }

    private volatile int micMode = 0;

    @SuppressLint("MissingPermission")
    private AudioRecord createRecorder(int minBufferBytes) {
        // Primero el microfono que eligio el artista (0 estandar, 1 video, 2 sin filtro); si el telefono
        // no lo tiene se prueba el siguiente. El estandar es el predeterminado: el sin filtro entra muy
        // bajo en muchos telefonos y el de reconocimiento de voz adelgaza una voz cantada.
        final int mic = MediaRecorder.AudioSource.MIC, cam = MediaRecorder.AudioSource.CAMCORDER,
            raw = MediaRecorder.AudioSource.UNPROCESSED, rec0 = MediaRecorder.AudioSource.VOICE_RECOGNITION;
        final int[][] orders = {{mic, cam, rec0}, {cam, mic, rec0}, {raw, mic, cam}};
        int[] sources = orders[micMode];
        String[] names = new String[sources.length];
        for (int i = 0; i < sources.length; i++) {
            names[i] = sources[i] == mic ? "MIC (estandar)" : sources[i] == cam ? "CAMCORDER (video)"
                : sources[i] == raw ? "UNPROCESSED (sin filtro)" : "VOICE_RECOGNITION (limpio)";
        }

        AudioFormat format = new AudioFormat.Builder()
            .setSampleRate(SAMPLE_RATE)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build();

        for (int i = 0; i < sources.length; i++) {
            try {
                AudioRecord rec = new AudioRecord.Builder()
                    .setAudioSource(sources[i])
                    .setAudioFormat(format)
                    .setBufferSizeInBytes(minBufferBytes)
                    .build();
                if (rec.getState() == AudioRecord.STATE_INITIALIZED) {
                    activeSourceName = names[i];
                    return rec;
                }
                rec.release();
            } catch (Exception ignored) {
                // Probar siguiente fuente
            }
        }
        return null;
    }

    private void runRecordLoop(int trackIndex, File outputFile, boolean withMonitor) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);

        int minBuf = AudioRecord.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuf <= 0) minBuf = 4096;
        int bufBytes = Math.max(minBuf * 2, 8192);

        AudioRecord recorder = createRecorder(bufBytes);
        if (recorder == null) {
            recording = false;
            if (listener != null) listener.onError("No se pudo iniciar el microfono.");
            return;
        }

        OutputStream fos = null;
        long totalBytes = 0;
        long startNs = System.nanoTime();
        long lastUiMs = 0;

        try {
            fos = new BufferedOutputStream(new FileOutputStream(outputFile), IO_BUFFER_BYTES);
            fos.write(new byte[WAV_HEADER_SIZE]);

            byte[] buffer = new byte[Math.min(bufBytes, 4096)];
            AudioTimestamp recTs = new AudioTimestamp();
            takeRecCallNs = System.nanoTime();
            recorder.startRecording();
            if (listener != null) {
                listener.onStatus("Grabando " + (trackIndex >= 0 ? "Voz " + (trackIndex + 1) : "toma")
                    + (withMonitor ? " (con mezcla) · " : " · ") + activeSourceName);
            }

            while (recording) {
                int read = recorder.read(buffer, 0, buffer.length);
                if (read > 0) {
                    fos.write(buffer, 0, read);
                    totalBytes += read;

                    long nowMs = (System.nanoTime() - startNs) / 1_000_000L;
                    if (nowMs - lastUiMs >= 60) {
                        lastUiMs = nowMs;
                        if (Build.VERSION.SDK_INT >= 24) {
                            try {
                                if (recorder.getTimestamp(recTs, AudioTimestamp.TIMEBASE_MONOTONIC) == AudioRecord.SUCCESS
                                    && recTs.framePosition > 0) {
                                    takeRecStartNs = recTs.nanoTime
                                        - recTs.framePosition * 1_000_000_000L / SAMPLE_RATE;
                                }
                            } catch (Exception ignored) {
                                // Sin marca de tiempo: se usa la hora de arranque.
                            }
                        }
                        float rms = computeRms(buffer, read);
                        if (listener != null) {
                            listener.onLevel(rms);
                            listener.onElapsedMs(nowMs);
                        }
                    }
                } else if (read < 0) {
                    // El microfono fallo: se guarda lo grabado y se avisa, sin quedarse dando vueltas.
                    if (listener != null) listener.onError("El microfono dejo de responder.");
                    break;
                }
            }

            fos.flush();
            fos.close();
            fos = null;

            writeWavHeader(outputFile, totalBytes);
            applySoftFades(outputFile, totalBytes);
            lastTakeBytes = totalBytes;

            if (listener != null) {
                long secs = (totalBytes / 2L) / SAMPLE_RATE;
                listener.onLevel(0f);
listener.onStatus((trackIndex >= 0 ? "Voz " + (trackIndex + 1) : "Toma") + " guardada (" + secs + " s) · " + activeSourceName);
            }
        } catch (IOException e) {
            if (listener != null) listener.onError("Error guardando audio: " + e.getMessage());
        } finally {
            recording = false;
            try { recorder.stop(); } catch (Exception ignored) {}
            recorder.release();
            if (fos != null) {
                try { fos.close(); } catch (IOException ignored) {}
            }
        }
    }

    private AudioTrack createOutputTrack(int minBuf) {
        AudioFormat format = new AudioFormat.Builder()
            .setSampleRate(SAMPLE_RATE)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build();

        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();

        return new AudioTrack.Builder()
            .setAudioAttributes(attrs)
            .setAudioFormat(format)
            .setBufferSizeInBytes(minBuf)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build();
    }

    private void runOverdubMixLoop(File beat, float bGain, File[] vocals, float[] vGains, int offsetMs) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);

        int minBuf = AudioTrack.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuf <= 0) minBuf = 4096;
        AudioTrack track = createOutputTrack(Math.max(minBuf * 4, 16384));

        InputStream beatIn = null;
        InputStream[] vocalIns = new InputStream[MAX_VOCAL_TRACKS];

        try {
            if (beat != null) beatIn = openWavStream(beat);
            long offsetBytes = msToEvenBytes(offsetMs);
            long vocalDelayRemaining = (offsetBytes > 0) ? offsetBytes : 0L;

            for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
                if (vocals[i] != null) {
                    vocalIns[i] = openWavStream(vocals[i]);
                    if (offsetBytes < 0) skipFully(vocalIns[i], -offsetBytes);
                }
            }

            byte[] bBuf = new byte[MIX_CHUNK_BYTES];
            byte[][] vBufs = new byte[MAX_VOCAL_TRACKS][MIX_CHUNK_BYTES];
            int[] vReads = new int[MAX_VOCAL_TRACKS];
            byte[] mixBuf = new byte[MIX_CHUNK_BYTES];

            track.play();

            while (recording) {
                int count = readAndMixNext(beatIn, bBuf, bGain, vocalIns, vBufs, vReads,
                    vGains, vocalDelayRemaining, mixBuf);
                if (count <= 0) break;
                if (vocalDelayRemaining > 0) {
                    vocalDelayRemaining = Math.max(0L, vocalDelayRemaining - count);
                }
                track.write(mixBuf, 0, count);
            }
        } catch (IOException ignored) {
        } finally {
            try { track.stop(); } catch (Exception ignored) {}
            track.release();
            closeStreams(beatIn, vocalIns);
        }
    }

    private void runMixPlayLoop(File beat, File[] vocals) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);

        int minBuf = AudioTrack.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuf <= 0) minBuf = 4096;
        AudioTrack track = createOutputTrack(Math.max(minBuf * 4, 16384));

        InputStream beatIn = null;
        InputStream[] vocalIns = new InputStream[MAX_VOCAL_TRACKS];
        long bytesPlayed = 0;
        long lastUiMs = 0;

        try {
            if (beat != null) beatIn = openWavStream(beat);
            long offsetBytes = msToEvenBytes(vocalOffsetMs);
            long vocalDelayRemaining = (offsetBytes > 0) ? offsetBytes : 0L;

            int activeCount = 0;
            for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
                if (vocals[i] != null) {
                    vocalIns[i] = openWavStream(vocals[i]);
                    if (offsetBytes < 0) skipFully(vocalIns[i], -offsetBytes);
                    activeCount++;
                }
            }

            byte[] bBuf = new byte[MIX_CHUNK_BYTES];
            byte[][] vBufs = new byte[MAX_VOCAL_TRACKS][MIX_CHUNK_BYTES];
            int[] vReads = new int[MAX_VOCAL_TRACKS];
            byte[] mixBuf = new byte[MIX_CHUNK_BYTES];

            track.play();
            if (listener != null) {
                listener.onStatus("Reproduciendo mezcla (" + (beat != null ? "beat + " : "")
                    + activeCount + " voz" + (activeCount == 1 ? "" : "es") + ")...");
            }

            while (playing) {
                int count = readAndMixNext(beatIn, bBuf, beatVolume, vocalIns, vBufs, vReads,
                    vocalVolumes, vocalDelayRemaining, mixBuf);
                if (count <= 0) break;
                if (vocalDelayRemaining > 0) {
                    vocalDelayRemaining = Math.max(0L, vocalDelayRemaining - count);
                }

                track.write(mixBuf, 0, count);
                bytesPlayed += count;

                long ms = (bytesPlayed / 2L) * 1000L / SAMPLE_RATE;
                if (ms - lastUiMs >= 80) {
                    lastUiMs = ms;
                    if (listener != null) {
                        listener.onElapsedMs(ms);
                        listener.onLevel(computeRms(mixBuf, count));
                    }
                }
            }
        } catch (IOException e) {
            if (listener != null) listener.onError("Error reproduciendo: " + e.getMessage());
        } finally {
            playing = false;
            try { track.stop(); } catch (Exception ignored) {}
            track.release();
            closeStreams(beatIn, vocalIns);
            if (listener != null) {
                listener.onLevel(0f);
                listener.onPlaybackFinished();
            }
        }
    }

    private void runExportMix(File beat, float bGain, File[] vocals, float[] vGains,
                              int offsetMs, File outputFile, ExportCallback callback) {
        InputStream beatIn = null;
        InputStream[] vocalIns = new InputStream[MAX_VOCAL_TRACKS];
        OutputStream fos = null;
        long totalBytes = 0;

        try {
            if (beat != null) beatIn = openWavStream(beat);
            long offsetBytes = msToEvenBytes(offsetMs);
            long vocalDelayRemaining = (offsetBytes > 0) ? offsetBytes : 0L;

            for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
                if (vocals[i] != null) {
                    vocalIns[i] = openWavStream(vocals[i]);
                    if (offsetBytes < 0) skipFully(vocalIns[i], -offsetBytes);
                }
            }

            fos = new BufferedOutputStream(new FileOutputStream(outputFile), IO_BUFFER_BYTES);
            fos.write(new byte[WAV_HEADER_SIZE]);

            byte[] bBuf = new byte[MIX_CHUNK_BYTES];
            byte[][] vBufs = new byte[MAX_VOCAL_TRACKS][MIX_CHUNK_BYTES];
            int[] vReads = new int[MAX_VOCAL_TRACKS];
            byte[] mixBuf = new byte[MIX_CHUNK_BYTES];

            while (true) {
                int count = readAndMixNext(beatIn, bBuf, bGain, vocalIns, vBufs, vReads,
                    vGains, vocalDelayRemaining, mixBuf);
                if (count <= 0) break;
                if (vocalDelayRemaining > 0) {
                    vocalDelayRemaining = Math.max(0L, vocalDelayRemaining - count);
                }
                fos.write(mixBuf, 0, count);
                totalBytes += count;
            }

            fos.flush();
            fos.close();
            fos = null;

            writeWavHeader(outputFile, totalBytes);
            exporting = false;
            if (callback != null) callback.onDone(outputFile);
        } catch (IOException e) {
            exporting = false;
            if (callback != null) callback.onError("Error exportando: " + e.getMessage());
        } finally {
            exporting = false;
            closeStreams(beatIn, vocalIns);
            if (fos != null) try { fos.close(); } catch (IOException ignored) {}
        }
    }

    private int readAndMixNext(InputStream beatIn, byte[] bBuf, float bGain,
                               InputStream[] vocalIns, byte[][] vBufs, int[] vReads,
                               float[] vGains, long vocalDelayRemaining, byte[] mixBuf) throws IOException {
        int bRead = (beatIn != null) ? readChunk(beatIn, bBuf, 0, bBuf.length) : -1;

        boolean anyVocalOpen = false;
        boolean anyVocalData = false;
        int vStart = 0;
        int maxVTotal = -1;

        for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
            vReads[i] = -1;
            if (vocalIns[i] != null) anyVocalOpen = true;
        }

        if (anyVocalOpen) {
            if (vocalDelayRemaining >= MIX_CHUNK_BYTES) {
                vStart = MIX_CHUNK_BYTES;
                maxVTotal = MIX_CHUNK_BYTES;
                anyVocalData = true;
            } else {
                vStart = (int) (vocalDelayRemaining & ~1L);
                for (int i = 0; i < MAX_VOCAL_TRACKS; i++) {
                    if (vocalIns[i] != null) {
                        int r = readChunk(vocalIns[i], vBufs[i], vStart, MIX_CHUNK_BYTES - vStart);
                        vReads[i] = r;
                        if (r > 0) {
                            anyVocalData = true;
                            int t = vStart + r;
                            if (t > maxVTotal) maxVTotal = t;
                        }
                    }
                }
            }
        }

        if (bRead <= 0 && !anyVocalData) return 0;

        int count = Math.max(bRead, maxVTotal);
        if (count <= 0) return 0;
        count = count & ~1;

        for (int i = 0; i < count; i += 2) {
            float s = 0f;
            if (i + 1 < bRead) {
                short bs = (short) ((bBuf[i] & 0xff) | (bBuf[i + 1] << 8));
                s += bs * bGain;
            }
            for (int t = 0; t < MAX_VOCAL_TRACKS; t++) {
                int vr = vReads[t];
                if (vr > 0 && i >= vStart && i + 1 < vStart + vr) {
                    short vs = (short) ((vBufs[t][i] & 0xff) | (vBufs[t][i + 1] << 8));
                    s += vs * vGains[t];
                }
            }
            // Limitador suave contra distorsion
            if (s > 30000f) s = 30000f + (s - 30000f) * 0.25f;
            if (s < -30000f) s = -30000f + (s + 30000f) * 0.25f;
            int out = Math.round(s);
            if (out > 32767) out = 32767;
            if (out < -32768) out = -32768;

            mixBuf[i] = (byte) (out & 0xff);
            mixBuf[i + 1] = (byte) ((out >> 8) & 0xff);
        }

        return count;
    }

    private void closeStreams(InputStream beatIn, InputStream[] vocalIns) {
        if (beatIn != null) try { beatIn.close(); } catch (IOException ignored) {}
        if (vocalIns != null) {
            for (int i = 0; i < vocalIns.length; i++) {
                if (vocalIns[i] != null) try { vocalIns[i].close(); } catch (IOException ignored) {}
            }
        }
    }

    private long msToEvenBytes(int ms) {
        long samples = ((long) ms * SAMPLE_RATE) / 1000L;
        return samples * 2L;
    }

    private void skipFully(InputStream fis, long bytesToSkip) throws IOException {
        long remaining = bytesToSkip;
        byte[] discard = new byte[2048];
        while (remaining > 0) {
            int want = (int) Math.min(discard.length, remaining);
            int read = fis.read(discard, 0, want);
            if (read <= 0) break;
            remaining -= read;
        }
    }

    private InputStream openWavStream(File wavFile) throws IOException {
        java.io.FileInputStream fis = new java.io.FileInputStream(wavFile);
        seekForward(fis, WAV_HEADER_SIZE);
        return new BufferedInputStream(fis, IO_BUFFER_BYTES);
    }

    private void seekForward(InputStream in, long bytes) throws IOException {
        long remaining = bytes;
        while (remaining > 0) {
            long s = in.skip(remaining);
            if (s <= 0) break;
            remaining -= s;
        }
        if (remaining > 0) skipFully(in, remaining);
    }

    /** Lee hasta llenar el bloque; solo devuelve menos al llegar al final del archivo. */
    private int readChunk(InputStream in, byte[] buf, int off, int len) throws IOException {
        int total = 0;
        while (total < len) {
            int r = in.read(buf, off + total, len - total);
            if (r <= 0) break;
            total += r;
        }
        return total > 0 ? total : (len == 0 ? 0 : -1);
    }

    private AudioTrack createStereoTrack(int bufferBytes) {
        AudioFormat format = new AudioFormat.Builder()
            .setSampleRate(SAMPLE_RATE)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
            .build();
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();
        return new AudioTrack.Builder()
            .setAudioAttributes(attrs)
            .setAudioFormat(format)
            .setBufferSizeInBytes(bufferBytes)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build();
    }

    /** Base de la toma: un solo hilo lee el archivo, suma el metronomo y lo entrega a la salida. */
    private void runBackingLoop(File backingPcm, int channels, long startMs, int bpm) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);

        int minBuf = AudioTrack.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT);
        if (minBuf <= 0) minBuf = 8192;

        AudioTrack track = null;
        InputStream in = null;
        try {
            track = createStereoTrack(Math.max(minBuf * 4, 32768));
            long frame = startMs * SAMPLE_RATE / 1000L;
            int frameBytes = Math.max(1, channels) * 2;
            if (backingPcm != null) {
                java.io.FileInputStream fis = new java.io.FileInputStream(backingPcm);
                seekForward(fis, frame * frameBytes);
                in = new BufferedInputStream(fis, IO_BUFFER_BYTES);
            }

            byte[] inBuf = new byte[TAKE_CHUNK_FRAMES * frameBytes];
            byte[] outBuf = new byte[TAKE_CHUNK_FRAMES * 4];
            double beatFrames = bpm > 0 ? SAMPLE_RATE * 60.0 / bpm : 0.0;
            double clickFrames = SAMPLE_RATE * 0.05;
            AudioTimestamp ts = new AudioTimestamp();

            takePlayCallNs = System.nanoTime();
            track.play();

            while (recording) {
                int got = in != null ? readChunk(in, inBuf, 0, inBuf.length) : -1;
                if (got <= 0) {
                    if (in != null) {
                        try { in.close(); } catch (IOException ignored) {}
                        in = null;
                    }
                    if (bpm <= 0) break;
                }
                int frames = got > 0 ? got / frameBytes : TAKE_CHUNK_FRAMES;
                if (frames <= 0) break;

                for (int f = 0; f < frames; f++) {
                    float l = 0f;
                    float r = 0f;
                    if (got > 0) {
                        int o = f * frameBytes;
                        l = (short) ((inBuf[o] & 0xff) | (inBuf[o + 1] << 8));
                        r = channels == 2 ? (short) ((inBuf[o + 2] & 0xff) | (inBuf[o + 3] << 8)) : l;
                    }
                    if (beatFrames > 0) {
                        long beat = (long) Math.floor(frame / beatFrames);
                        double into = frame - beat * beatFrames;
                        if (into < clickFrames) {
                            double t = into / SAMPLE_RATE;
                            double freq = beat % 4 == 0 ? 1600.0 : 1000.0;
                            float click = (float) (6500.0 * Math.sin(2.0 * Math.PI * freq * t) * Math.exp(-106.0 * t));
                            l += click;
                            r += click;
                        }
                    }
                    int li = Math.round(Math.max(-32768f, Math.min(32767f, l)));
                    int ri = Math.round(Math.max(-32768f, Math.min(32767f, r)));
                    int o = f * 4;
                    outBuf[o] = (byte) (li & 0xff);
                    outBuf[o + 1] = (byte) ((li >> 8) & 0xff);
                    outBuf[o + 2] = (byte) (ri & 0xff);
                    outBuf[o + 3] = (byte) ((ri >> 8) & 0xff);
                    frame++;
                }

                if (track.write(outBuf, 0, frames * 4) < 0) break;
                try {
                    if (track.getTimestamp(ts) && ts.framePosition > 0) {
                        takePlayStartNs = ts.nanoTime - ts.framePosition * 1_000_000_000L / SAMPLE_RATE;
                    }
                } catch (Exception ignored) {
                    // Sin marca de tiempo: se usa la hora de arranque.
                }
            }
        } catch (Exception e) {
            if (listener != null) listener.onStatus("La base no pudo sonar: " + e.getMessage());
        } finally {
            if (track != null) {
                try { track.pause(); track.flush(); } catch (Exception ignored) {}
                try { track.stop(); } catch (Exception ignored) {}
                track.release();
            }
            if (in != null) try { in.close(); } catch (IOException ignored) {}
        }
    }

    private float computeRms(byte[] data, int len) {
        int samples = len / 2;
        if (samples <= 0) return 0f;
        double sum = 0.0;
        for (int i = 0; i + 1 < len; i += 2) {
            short s = (short) ((data[i] & 0xff) | (data[i + 1] << 8));
            double n = s / 32768.0;
            sum += n * n;
        }
        return (float) Math.min(1.0, Math.sqrt(sum / samples) * 3.0);
    }

    private void writeWavHeader(File wavFile, long dataBytes) throws IOException {
        RandomAccessFile raf = new RandomAccessFile(wavFile, "rw");
        try {
            long totalDataLen = dataBytes + 36;
            long byteRate = SAMPLE_RATE * 2L;
            byte[] h = new byte[WAV_HEADER_SIZE];
            h[0] = 'R'; h[1] = 'I'; h[2] = 'F'; h[3] = 'F';
            h[4] = (byte) (totalDataLen & 0xff);
            h[5] = (byte) ((totalDataLen >> 8) & 0xff);
            h[6] = (byte) ((totalDataLen >> 16) & 0xff);
            h[7] = (byte) ((totalDataLen >> 24) & 0xff);
            h[8] = 'W'; h[9] = 'A'; h[10] = 'V'; h[11] = 'E';
            h[12] = 'f'; h[13] = 'm'; h[14] = 't'; h[15] = ' ';
            h[16] = 16; h[17] = 0; h[18] = 0; h[19] = 0;
            h[20] = 1; h[21] = 0;
            h[22] = 1; h[23] = 0;
            h[24] = (byte) (SAMPLE_RATE & 0xff);
            h[25] = (byte) ((SAMPLE_RATE >> 8) & 0xff);
            h[26] = (byte) ((SAMPLE_RATE >> 16) & 0xff);
            h[27] = (byte) ((SAMPLE_RATE >> 24) & 0xff);
            h[28] = (byte) (byteRate & 0xff);
            h[29] = (byte) ((byteRate >> 8) & 0xff);
            h[30] = (byte) ((byteRate >> 16) & 0xff);
            h[31] = (byte) ((byteRate >> 24) & 0xff);
            h[32] = 2; h[33] = 0;
            h[34] = 16; h[35] = 0;
            h[36] = 'd'; h[37] = 'a'; h[38] = 't'; h[39] = 'a';
            h[40] = (byte) (dataBytes & 0xff);
            h[41] = (byte) ((dataBytes >> 8) & 0xff);
            h[42] = (byte) ((dataBytes >> 16) & 0xff);
            h[43] = (byte) ((dataBytes >> 24) & 0xff);
            raf.seek(0);
            raf.write(h);
        } finally {
            raf.close();
        }
    }

    private void applySoftFades(File wavFile, long dataBytes) {
        int totalSamples = (int) (dataBytes / 2L);
        int fade = Math.min(FADE_SAMPLES, totalSamples / 4);
        if (fade <= 0) return;

        RandomAccessFile raf = null;
        try {
            raf = new RandomAccessFile(wavFile, "rw");
            byte[] buf = new byte[fade * 2];

            raf.seek(WAV_HEADER_SIZE);
            raf.readFully(buf);
            for (int i = 0; i < fade; i++) {
                short s = (short) ((buf[i * 2] & 0xff) | (buf[i * 2 + 1] << 8));
                short f = (short) (s * (i / (float) fade));
                buf[i * 2] = (byte) (f & 0xff);
                buf[i * 2 + 1] = (byte) ((f >> 8) & 0xff);
            }
            raf.seek(WAV_HEADER_SIZE);
            raf.write(buf);

            long endOffset = WAV_HEADER_SIZE + (totalSamples - fade) * 2L;
            raf.seek(endOffset);
            raf.readFully(buf);
            for (int i = 0; i < fade; i++) {
                short s = (short) ((buf[i * 2] & 0xff) | (buf[i * 2 + 1] << 8));
                short f = (short) (s * ((fade - 1 - i) / (float) fade));
                buf[i * 2] = (byte) (f & 0xff);
                buf[i * 2 + 1] = (byte) ((f >> 8) & 0xff);
            }
            raf.seek(endOffset);
            raf.write(buf);
        } catch (IOException ignored) {
        } finally {
            if (raf != null) try { raf.close(); } catch (IOException ignored) {}
        }
    }
}
