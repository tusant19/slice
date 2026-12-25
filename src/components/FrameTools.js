import { Input, ALL_FORMATS, BlobSource, VideoSampleSink, EncodedPacketSink, Output, BufferTarget, Mp4OutputFormat, CanvasSource, Quality, AudioBufferSink, AudioBufferSource } from 'mediabunny'

let audioContext = null;
const audioPlaybackSources = new Set();
let audioPlaybackGeneration = 0;
// Keep two resized frame windows so forward scrubbing can read ahead without caching the whole source.
const MAX_CACHED_FRAME_BYTES = 192 * 1024 * 1024;
const MAX_FRAME_WINDOW_BYTES = 48 * 1024 * 1024;
const INITIAL_FRAME_WINDOW_SIZE = 6;
const cachedVideoFrames = new Map();
const pendingFrameWindows = new Map();
const pendingFrameDraws = new Map();
const frameFileIds = new WeakMap();
const frameWindowSizes = new Map();
const latestRequestedFrames = new Map();
let cachedVideoFrameBytes = 0;
let nextFrameFileId = 0;

async function drawFrameOnCanvas(file, timeStamp, ctx) {
    const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
    });

    const videoTrack = await input.getPrimaryVideoTrack();
    if (videoTrack) {
        const decodable = await videoTrack.canDecode();
        if (decodable) {
            const sink = new VideoSampleSink(videoTrack);
            const frame = await sink.getSample(timeStamp);
            if (frame) {
                try {
                    frame.drawWithFit(ctx, {
                        fit: 'contain',
                    });
                } finally {
                    frame.close();
                }
            }
        }
    }
}

async function getFrameBitmapAtTimestamp(file, timestamp) {
    console.log('Getting frame bitmap at timestamp:', timestamp, 'for file:', file.name);
    const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
    });
    let bitmap = null;
    const videoTrack = await input.getPrimaryVideoTrack();
    if (videoTrack) {
        const decodable = await videoTrack.canDecode();
        if (decodable) {
            const sink = new VideoSampleSink(videoTrack);
            const frame = await sink.getSample(timestamp);
            try {
                bitmap = await createImageBitmap(
                    frame.toVideoFrame()
                );
            } catch (error) {
                console.error('Error creating ImageBitmap:', error);
            }
            frame.close();
        }
    }
    return bitmap;
}

async function getFramesBitmapsForFileUsingWebCodecs(file, duration, frameRate, startFrame, onFrame) {
    // use webcodecs to get the frames faster than mediabunny
    if (startFrame === undefined) console.log('Getting frames bitmaps for file using WebCodecs:', file.name);
    const timestamps = [];
    for (let i = 0; i < duration; i += 1 / frameRate) {
        timestamps.push(i);
    }
    const frames = [];
    const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
    });

    const videoTrack = await input.getPrimaryVideoTrack();
    let sink = new EncodedPacketSink(videoTrack);
    let config = await videoTrack.getDecoderConfig();
    const scale = startFrame === undefined ? 1 : Math.min(1, 1920 / config.codedWidth, 1080 / config.codedHeight);
    const width = Math.max(1, Math.round(config.codedWidth * scale));
    const height = Math.max(1, Math.round(config.codedHeight * scale));
    const maxFrames = startFrame === undefined ? Infinity : Math.max(1, Math.floor(MAX_FRAME_WINDOW_BYTES / (width * height * 4)));
    let decoderError = null;
    let wakeForDequeue = null;
    const bitmapPromises = [];
    const decoder = new VideoDecoder({
        output: (frame) => {
            const index = startFrame === undefined ? frames.length : Math.round(frame.timestamp * frameRate / 1_000_000) - startFrame;
            if (startFrame !== undefined && (index < 0 || index >= maxFrames)) return frame.close();
            frames[index] = null;
            const bitmap = startFrame === undefined
                ? createImageBitmap(frame)
                : createImageBitmap(frame, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
            bitmapPromises.push(bitmap.then(image => {
                frames[index] = image;
                onFrame?.(index, image);
            }).finally(() => frame.close()));
        },
        error: (error) => {
            console.error('VideoDecoder error:', error);
            decoderError = error;
            wakeForDequeue?.();
        },
    });
    decoder.addEventListener('dequeue', () => wakeForDequeue?.());

    decoder.configure(config);
    // Start at the nearest key packet so decoding a window doesn't begin at the start of the file.
    const startPacket = startFrame === undefined ? null : await sink.getKeyPacket(startFrame / frameRate) || await sink.getFirstKeyPacket();
    const endTime = startFrame === undefined ? Infinity : (startFrame + maxFrames) / frameRate;
    for await (let packet of sink.packets(startPacket || undefined)) {
        if (startFrame !== undefined && packet.type === 'key' && packet.timestamp > endTime) break;
        while (decoder.decodeQueueSize > 5) {
            if (decoderError) throw decoderError;
            await new Promise(resolve => { wakeForDequeue = resolve; });
            wakeForDequeue = null;
        }
        if (decoderError) throw decoderError;
        decoder.decode(packet.toEncodedVideoChunk())
    }
    await decoder.flush();
    decoder.close();
    if (startFrame === undefined) console.log("got em frames")
    await Promise.all(bitmapPromises);
    return startFrame === undefined ? frames : { frames, windowSize: maxFrames };
}

async function getFileDetails(file, ctx) {
    const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
    });
    
    let duration = await input.computeDuration();
    console.log('File duration from computeDuration():', duration, 'seconds');
    const videoTrack = await input.getPrimaryVideoTrack();
    let decodable = await videoTrack.canDecode();
    if (!decodable) {
        console.error('File cannot be decoded:', file.name);
        return null;
    }
    let frameRate = null;
    if (videoTrack) {
        let FrameRateMetrics = await videoTrack.computeFrameRateMetrics();
        frameRate = FrameRateMetrics.bestGuessFrameRate;
        console.log('File frame rate from computeFrameRateMetrics():', frameRate, 'fps');
    }
    if (ctx) {
        await drawFrameOnCanvas(file, 0, ctx);
    }
    return {
        name: file.name,
        size: file.size,
        type: file.type,
        lastModified: file.lastModified,
        frameRate: frameRate,
        duration: duration,
        time_added: new Date().toISOString(),
    };
}

function getCanvasSize(canvas) {
    return {
        width: canvas.width,
        height: canvas.height
    };
}

function setCanvasSize(canvas, width, height) {
    canvas.canvas.width = width;
    canvas.canvas.height = height;
}

async function getFramesOfFileForCaching(file, duration, frameRate) {
    console.log('Caching frames for file:', file.name);
    console.log('Duration:', duration, 'seconds');
    console.log('Frame rate:', frameRate, 'fps');
    let processStartTime = performance.now();
    const timestamps = [];
    for (let i = 0; i < duration; i += 1 / frameRate) {
        timestamps.push(i);
    }
    const frames = [];
    if (timestamps.length >= 2) {
        frames.push(...(await getFramesBitmapsForFileUsingWebCodecs(file, duration, frameRate)));
    } else if (timestamps.length === 1) {
        const frame = await getFrameBitmapAtTimestamp(file, timestamps[0]);
        if (frame) {
            frames.push(frame);
        }
    }
    let processEndTime = performance.now();
    console.log(`Caching frames took ${processEndTime - processStartTime} milliseconds`);
    return frames;
}

function cacheVideoFrame(fileId, frameIndex, frame) {
    const key = `${fileId}:${frameIndex}`;
    const oldEntry = cachedVideoFrames.get(key);
    if (oldEntry) {
        cachedVideoFrameBytes -= oldEntry.bytes;
        oldEntry.frame.close();
    }
    const entry = { frame, bytes: frame.width * frame.height * 4 };
    cachedVideoFrames.set(key, entry);
    cachedVideoFrameBytes += entry.bytes;
    while (cachedVideoFrameBytes > MAX_CACHED_FRAME_BYTES) {
        const [oldKey, oldestEntry] = cachedVideoFrames.entries().next().value;
        cachedVideoFrames.delete(oldKey);
        cachedVideoFrameBytes -= oldestEntry.bytes;
        oldestEntry.frame.close();
    }
    return entry;
}

function resolvePendingFrameDraws(key, frame) {
    const waiters = pendingFrameDraws.get(key);
    if (!waiters) return;
    pendingFrameDraws.delete(key);
    waiters.forEach(resolve => resolve(frame));
}

async function drawFrameAtIndex(file, frameIndex, frameRate, ctx, isCurrent, prefetch = false, clearCanvas = true) {
    if ((!ctx && !prefetch) || !Number.isFinite(frameIndex) || !Number.isFinite(frameRate) || frameRate <= 0) return false;
    const requestStarted = performance.now();
    let fileId = frameFileIds.get(file);
    if (fileId === undefined) {
        fileId = nextFrameFileId++;
        frameFileIds.set(file, fileId);
    }
    if (!prefetch) latestRequestedFrames.set(fileId, frameIndex);
    const key = `${fileId}:${frameIndex}`;
    let bitmap = cachedVideoFrames.get(key);
    if (!bitmap) {
        // Six 1080p RGBA frames fit in the window budget until the exact size is known.
        const windowSize = frameWindowSizes.get(fileId) || INITIAL_FRAME_WINDOW_SIZE;
        const windowStart = Math.floor(frameIndex / windowSize) * windowSize;
        const windowKey = `${fileId}:${windowStart}`;
        let pending = pendingFrameWindows.get(windowKey);
        let frameReady;
        if (!prefetch) {
            // Draw the requested frame immediately instead of waiting for the whole window to finish.
            frameReady = new Promise(resolve => {
                const waiters = pendingFrameDraws.get(key) || [];
                waiters.push(frame => {
                    const shouldDraw = frame && (!isCurrent || isCurrent());
                    if (shouldDraw) drawCachedFrameOnCanvas(frame, ctx, clearCanvas);
                    resolve(!!shouldDraw);
                });
                pendingFrameDraws.set(key, waiters);
            });
        }
        if (!pending) {
            const decodeStarted = performance.now();
            console.info('[frame-cache] decode start', { file: file.name, frame: frameIndex, windowStart });
            pending = getFramesBitmapsForFileUsingWebCodecs(file, 0, frameRate, windowStart, (index, frame) => {
                const frameKey = `${fileId}:${windowStart + index}`;
                const entry = cacheVideoFrame(fileId, windowStart + index, frame);
                resolvePendingFrameDraws(frameKey, entry.frame);
            })
                .then(({ frames, windowSize: decodedWindowSize }) => {
                    frameWindowSizes.set(fileId, decodedWindowSize);
                    const decodedFrames = frames.filter(Boolean).length;
                    for (let index = windowStart; index < windowStart + decodedWindowSize; index++) {
                        resolvePendingFrameDraws(`${fileId}:${index}`, cachedVideoFrames.get(`${fileId}:${index}`)?.frame || null);
                    }
                    console.info('[frame-cache] decode done', {
                        file: file.name,
                        windowStart,
                        frames: decodedFrames,
                        frameSize: frames.find(Boolean) && `${frames.find(Boolean).width}x${frames.find(Boolean).height}`,
                        elapsedMs: Math.round(performance.now() - decodeStarted),
                        cacheMiB: Math.round(cachedVideoFrameBytes / 1024 / 1024),
                    });
                    const latestFrame = latestRequestedFrames.get(fileId);
                    // Prefetch one adjacent window only while the requested frame is still nearby.
                    if (latestFrame >= windowStart && latestFrame < windowStart + decodedWindowSize * 2) {
                        setTimeout(() => drawFrameAtIndex(file, windowStart + decodedWindowSize, frameRate, null, undefined, true)
                            .catch(error => console.error('[frame-cache] prefetch failed', { file: file.name, windowStart, error })), 0);
                    }
                })
                .catch(error => {
                    console.error('[frame-cache] decode failed', { file: file.name, windowStart, error });
                    for (let index = windowStart; index < windowStart + windowSize; index++) {
                        resolvePendingFrameDraws(`${fileId}:${index}`, null);
                    }
                })
                .finally(() => pendingFrameWindows.delete(windowKey));
            pendingFrameWindows.set(windowKey, pending);
        }
        if (prefetch) {
            return (await pending) !== false;
        }
        const drawn = await frameReady;
        const waitedMs = Math.round(performance.now() - requestStarted);
        if (waitedMs > 50 && drawn && (!isCurrent || isCurrent())) console.info('[frame-cache] frame wait', { file: file.name, frame: frameIndex, waitedMs, found: true });
        if (!drawn && isCurrent && isCurrent()) return false;
        return drawn;
    }
    if (!bitmap || (isCurrent && !isCurrent())) return false;
    if (prefetch) return true;
    cachedVideoFrames.delete(key);
    cachedVideoFrames.set(key, bitmap);
    drawCachedFrameOnCanvas(bitmap.frame, ctx, clearCanvas);
    return true;
}

async function drawCachedFrameOnCanvas (frame, ctx, clearCanvas = true) {
    if (!ctx || !frame) {
        //TO FIX: last few frames of video are not being drawn on canvas
        return;
    }
    if (clearCanvas) {
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    //get offsets and sizes needed to fit the frame into the canvas dimensions (centered)
    let getDrawingOffsets = fitToAspectRatio(frame.width, frame.height, ctx.canvas.width, ctx.canvas.height);
    //draw the frame on the canvas
    if (frame) {
        ctx.drawImage(frame, getDrawingOffsets.x, getDrawingOffsets.y, getDrawingOffsets.width, getDrawingOffsets.height);
    }
};

function fitToAspectRatio(srcClipWidth, srcClipHeight, projectWidth, ProjectHeight) {
    //get offsets and sizes needed to fit the src clip into the project dimensions (centered)
    let srcAspectRatio = srcClipWidth / srcClipHeight;
    let projectAspectRatio = projectWidth / ProjectHeight;
    let drawWidth, drawHeight, offsetX, offsetY;
    let srcWidth = srcClipWidth;
    let srcHeight = srcClipHeight;
    let isOverFlowing = false;
    let tryCount = 0;
    //scale the source clip to fit the project dimensions while maintaining aspect ratio
    if (srcWidth > projectWidth || srcHeight > ProjectHeight) {
        isOverFlowing = true;
    } 
    while (isOverFlowing) {
        if (srcWidth > projectWidth) {
            srcWidth = projectWidth;
            srcHeight = srcWidth / srcAspectRatio;
        }
        if (srcHeight > ProjectHeight) {
            srcHeight = ProjectHeight;
            srcWidth = srcHeight * srcAspectRatio;
        }
        if (srcWidth <= projectWidth && srcHeight <= ProjectHeight) {
            isOverFlowing = false;
        } else {
            tryCount++;
            if (tryCount > 2) {
                console.error('Could not fit source clip into project dimensions');
                break;
            }
        }
    }

    if (srcAspectRatio > projectAspectRatio) {
        // Source is wider than project, so we need to crop the width
        drawWidth = projectWidth;
        drawHeight = projectWidth / srcAspectRatio;
    } else {
        // Source is taller than project, so we need to crop the height
        drawWidth = ProjectHeight * srcAspectRatio;
        drawHeight = ProjectHeight;
    }
    offsetX = (projectWidth - drawWidth) / 2;
    offsetY = (ProjectHeight - drawHeight) / 2;
    return { width: drawWidth, height: drawHeight, x: offsetX, y: offsetY };
}
 
async function exportToMp4(projectDuration, frameRate, videoClips, audioClips, exportCanvas, width, height) {
    let target = new BufferTarget();
    const output = new Output({
        format: new Mp4OutputFormat(),
        target: target,
    });

    const videoSource = new CanvasSource(exportCanvas, {
        codec: 'avc',
        quality: new Quality('high'),
    });
    const audioSource = audioClips.length ? new AudioBufferSource({
        codec: 'aac',
        quality: new Quality('high'),
    }) : null;

    output.addVideoTrack(videoSource, {
        frameRate: frameRate,
    });
    if (audioSource) output.addAudioTrack(audioSource);

    output.start();

    let frameCount = 0;
    const totalFrames = Math.ceil(projectDuration * frameRate);
    const frameInterval = 1 / frameRate;
    for (let i = 0; i < totalFrames; i++) {
        let timestamp = i * frameInterval;
        //find active clips at this timestamp
        let activeClips = videoClips.filter(clip => {
            return clip.startTimeOnTimeline <= timestamp && clip.endTimeOnTimeline > timestamp;
        }).sort((a, b) => a.trackIndex - b.trackIndex || a.startTimeOnTimeline - b.startTimeOnTimeline);
        if (activeClips.length) {
            for (let j = 0; j < activeClips.length; j++) {
                const clip = activeClips[j];
                const sourceTime = timestamp - clip.startTimeOnTimeline + clip.insideClipStartTime;
                await drawFrameAtIndex(clip.file, Math.floor(sourceTime * clip.frameRate), clip.frameRate, exportCanvas.getContext('2d'), undefined, false, j === 0);
            }
        } else {
            exportCanvas.getContext('2d').clearRect(0, 0, width, height);
        }
        let frameDuration = Math.min(1 / frameRate, projectDuration - timestamp);
        frameCount++;
        await videoSource.add(
            timestamp,
            frameDuration
        )
    }
    videoSource.close();
    if (audioSource) {
        const sampleRate = 48000;
        const offlineContext = new OfflineAudioContext(2, Math.ceil(projectDuration * sampleRate), sampleRate);
        for (const clip of audioClips) {
            for (const chunk of clip.chunks ?? []) {
                const sourceStart = Math.max(clip.insideClipStartTime, chunk.timestamp);
                const sourceEnd = Math.min(clip.insideClipEndTime, chunk.timestamp + chunk.buffer.duration);
                const timelineStart = clip.startTimeOnTimeline + sourceStart - clip.insideClipStartTime;
                if (sourceStart >= sourceEnd || timelineStart >= projectDuration) continue;
                const source = offlineContext.createBufferSource();
                source.buffer = chunk.buffer;
                source.connect(offlineContext.destination);
                source.start(
                    timelineStart,
                    sourceStart - chunk.timestamp,
                    Math.min(sourceEnd - sourceStart, projectDuration - timelineStart)
                );
            }
        }
        await audioSource.add(await offlineContext.startRendering());
        audioSource.close();
    }
    await output.finalize();
    //make the file dowload on the browser
    const url = URL.createObjectURL(new Blob([target.buffer], { type: 'video/mp4' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'export.mp4';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);

}

async function getAudioPacketsOfFileForCaching(file) {
    console.log('Caching audio packets for file:', file.name);
    const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
    });
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!audioTrack) return [];
    const sink = new AudioBufferSink(audioTrack);
    let chunks = [];
    for await (let { buffer, timestamp } of sink.buffers()) {
        chunks.push({ buffer, timestamp });
    }
    return chunks;
}

async function resumeAudioPlayback() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    await audioContext.resume();
    return audioContext.currentTime;
}

function getAudioPlaybackTime() {
    return audioContext?.currentTime ?? 0;
}

async function playAudioBufferChunks(chunks, startTime, endTime, delay = 0, playbackStart) {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    const generation = audioPlaybackGeneration;
    await audioContext.resume();
    if (generation !== audioPlaybackGeneration) return;
    const contextStart = (playbackStart ?? audioContext.currentTime) + delay;
    for (const chunk of chunks) {
        const chunkEnd = chunk.timestamp + chunk.buffer.duration;
        const sourceStart = Math.max(startTime, chunk.timestamp);
        const sourceEnd = Math.min(endTime, chunkEnd);
        if (sourceStart >= sourceEnd) continue;
        let source = audioContext.createBufferSource();
        source.buffer = chunk.buffer;
        source.connect(audioContext.destination);
        audioPlaybackSources.add(source);
        source.onended = () => audioPlaybackSources.delete(source);
        source.start(
            contextStart + sourceStart - startTime,
            sourceStart - chunk.timestamp,
            sourceEnd - sourceStart
        );
    }
}

function stopAudioPlayback() {
    audioPlaybackGeneration++;
    for (const source of audioPlaybackSources) source.stop();
    audioPlaybackSources.clear();
}
        

export { drawFrameOnCanvas, setCanvasSize, getCanvasSize, getFileDetails, getFramesOfFileForCaching, drawCachedFrameOnCanvas, drawFrameAtIndex, exportToMp4, getAudioPacketsOfFileForCaching, playAudioBufferChunks, stopAudioPlayback, resumeAudioPlayback, getAudioPlaybackTime };