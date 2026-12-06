import { Input, ALL_FORMATS, BlobSource, VideoSampleSink } from 'mediabunny'

async function drawFrameOnCanvas(file, timeStampt, ctx, width) {
    const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
    });

    const videoTrack = await input.getPrimaryVideoTrack();
    if (videoTrack) {
        const decodable = await videoTrack.canDecode();
        if (decodable) {
            const sink = new VideoSampleSink(videoTrack);
            const frame = await sink.getSample(timeStampt);
            frame.drawWithFit(ctx, {
                fit: 'contain',
            });
        }
    }
}

function getFileDetails(file) {
    const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
    });

    let duration = input.computeDuration();
    const videoTrack = input.getPrimaryVideoTrack();
    if (videoTrack) {
        let frameRateMetrics = videoTrack.getFrameRateMetrics();
        let frameRate = frameRateMetrics.bestGuessFrameRate;
    }
    return {
        name: file.name,
        size: file.size,
        type: file.type,
        lastModified: file.lastModified,
        frameRate: frameRate,
        duration: duration,
    };
}

function getCanvasSize(canvas) {
    return {
        width: canvas.canvas.width,
        height: canvas.canvas.height
    };
}

function setCanvasSize(canvas, width, height) {
    canvas.canvas.width = width;
    canvas.canvas.height = height;
}


export { drawFrameOnCanvas, setCanvasSize, getCanvasSize, getFileDetails}