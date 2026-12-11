import { Input, ALL_FORMATS, BlobSource, VideoSampleSink } from 'mediabunny'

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

async function getFrameAtTimestamp(file, timestamp) {
    const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
    });
    const videoTrack = await input.getPrimaryVideoTrack();
    if (videoTrack) {
        const decodable = await videoTrack.canDecode();
        if (decodable) {
            const sink = new VideoSampleSink(videoTrack);
            const frame = await sink.getSample(timestamp);
            return frame;
        }
    }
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
        let frameRateMetrics = videoTrack.computeFrameRateMetrics();
        frameRate = frameRateMetrics.bestGuessFrameRate;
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


export { drawFrameOnCanvas, setCanvasSize, getCanvasSize, getFileDetails}