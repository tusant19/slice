import { Input, ALL_FORMATS, BlobSource, VideoSampleSink } from 'mediabunny'


//deprecated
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
    const timestamps = [];
    for (let i = 0; i < duration; i += 1 / frameRate) {
        timestamps.push(i);
    }
    const frames = [];
    for (const timestamp of timestamps) {
        frames.push(await getFrameBitmapAtTimestamp(file, timestamp));
    }
    return frames;
}

async function drawCachedFrameOnCanvas (frame, ctx) {
    console.log('Drawing cached frame on canvas');
    console.log('Frame:', frame);
    if (frame) {
        console.log(frame); 
        ctx.drawImage(frame, 0, 0, ctx.canvas.width, ctx.canvas.height);
    }
};

export { drawFrameOnCanvas, setCanvasSize, getCanvasSize, getFileDetails, getFramesOfFileForCaching, drawCachedFrameOnCanvas };