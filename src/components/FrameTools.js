import { Input, ALL_FORMATS, BlobSource, VideoSampleSink, EncodedPacketSink, Output, BufferTarget, Mp4OutputFormat, CanvasSource, Quality } from 'mediabunny'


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
            frame.drawWithFit(ctx, {
                fit: 'contain',
            });
            frame.close();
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

async function getFramesBitmapsForFileUsingWebCodecs(file, duration, frameRate) {
    // use webcodecs to get the frames faster than mediabunny
    console.log('Getting frames bitmaps for file using WebCodecs:', file.name);
    console.log('Duration:', duration, 'seconds');
    console.log('Frame rate:', frameRate, 'fps');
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
    let decoderError = null;
    let wakeForDequeue = null;
    const bitmapPromises = [];
    const decoder = new VideoDecoder({
        output: (frame) => {
            const index = frames.length;
            frames.push(null);
            bitmapPromises.push(createImageBitmap(frame).then(bitmap => { frames[index] = bitmap; }).finally(() => frame.close()));
        },
        error: (error) => {
            console.error('VideoDecoder error:', error);
            decoderError = error;
            wakeForDequeue?.();
        },
    });
    decoder.addEventListener('dequeue', () => wakeForDequeue?.());

    let config = await videoTrack.getDecoderConfig();
    decoder.configure(config);

    for await (let packet of sink.packets()) {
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
    console.log("got em frames")
    await Promise.all(bitmapPromises);
    return frames;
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

async function drawCachedFrameOnCanvas (frame, ctx, bgColor ) {
    if (!ctx || !frame) {
        //TO FIX: last few frames of video are not being drawn on canvas
        return;
    }
    //draw black base
    let colorForBg = bgColor || 'black';
    ctx.fillStyle = colorForBg;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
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
 
async function exportToMp4(projectDuration, frameRate, videoClips, exportCanvas, width, height) {
    let target = new BufferTarget();
    const output = new Output({
        format: new Mp4OutputFormat(),
        target: target,
    });

    const videoSource = new CanvasSource(exportCanvas, {
        codec: 'avc',
        quality: new Quality('high'),
    });

    output.addVideoTrack(videoSource, {
        frameRate: frameRate,
    });

    output.start();

    let frameCount = 0;
    const totalFrames = Math.ceil(projectDuration * frameRate);
    const frameInterval = 1 / frameRate;
    for (let i = 0; i < totalFrames; i++) {
        let timestamp = i * frameInterval;
        //find active clips at this timestamp
        let activeClips = videoClips.filter(clip => {
            return clip.startTimeOnTimeline <= timestamp && clip.endTimeOnTimeline >= timestamp;
        });
        for (let clip of activeClips) {
            //draw the clip frame on the canvas
            let clipFrame = clip.cachedFrames[Math.floor((timestamp - clip.startTimeOnTimeline) * clip.frameRate)];
            if (clipFrame) {
                drawCachedFrameOnCanvas(clipFrame, exportCanvas.getContext('2d'));
            }
        }
        let frameDuration = Math.min(1 / frameRate, projectDuration - timestamp);
        frameCount++;
        await videoSource.add(
            timestamp,
            frameDuration
        )
    }
    videoSource.close();
    await output.finalize();
    //make the file dowload on the browser
    const url = URL.createObjectURL(new Blob([target.buffer], { type: 'video/mp4' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'export.mp4';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);

}

export { drawFrameOnCanvas, setCanvasSize, getCanvasSize, getFileDetails, getFramesOfFileForCaching, drawCachedFrameOnCanvas, exportToMp4 };