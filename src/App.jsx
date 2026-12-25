import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import './App.css'
import { drawFrameOnCanvas, setCanvasSize, getFileDetails, getCanvasSize, drawFrameAtIndex, exportToMp4, getAudioPacketsOfFileForCaching, playAudioBufferChunks, stopAudioPlayback, resumeAudioPlayback, getAudioPlaybackTime } from './components/FrameTools.js'

  // Ive tried my best to comment stuff but I often forgor
  // I apologize in advance for the large file but I was too lazy to make this project a spiderweb of imports

function App() {
  const renderStartedAtRef = useRef(performance.now())
  renderStartedAtRef.current = performance.now()
  const [testFile, setTestFile] = useState(null)
  const [testFrame, setTestFrame] = useState(0)
  const [page, setPage] = useState("edit")
  const canvasRef = useRef(null)
  const editCanvasRef = useRef(null)
  const filesRef = useRef([])
  const [fileDetails, setFileDetails] = useState([])
  const fileCanvasRefs = useRef([])
  const [pixelsPerSecond, setPixelsPerSecond] = useState(100)
  const [duration, setDuration] = useState(window.innerWidth * 0.9 / pixelsPerSecond)
  const currentTimeRef = useRef(0)
  const [currentTimeState, setCurrentTimeState] = useState(0)
  const [timelineScrollLeft, setTimelineScrollLeft] = useState(0)
  const timelineScrollbarRef = useRef(null)
  const startXRef = useRef(0)
  const isDraggingRef = useRef(false)
  const endXRef = useRef(0)
  const timerRef = useRef(0)
  const videoTrackCount = useRef(1)
  const [videoTrackCountState, setVideoTrackCountState] = useState(1)
  const audioTrackCount = useRef(1)
  const [audioTrackCountState, setAudioTrackCountState] = useState(1)

  const [videoClips, setVideoClips] = useState([])
  const videoClipsRef = useRef(videoClips)
  videoClipsRef.current = videoClips
  const [audioClips, setAudioClips] = useState([])
  const audioClipsRef = useRef(audioClips)
  audioClipsRef.current = audioClips
  const projectFrameRateRef = useRef(30)
  const framesOfFilesRef = useRef({})
  const projectHeightRef = useRef(1080)
  const projectWidthRef = useRef(1920)
  const playTimerRef = useRef(null)
  const playbackAudioTimeRef = useRef(0)
  const playbackTimelineTimeRef = useRef(0)
  const playbackClockReadyRef = useRef(false)
  let multiplierToGetToHeightFromWidth = projectHeightRef.current / projectWidthRef.current

  const isDraggingClipRef = useRef(false)
  const clipDragStartXRef = useRef(0)
  const clipDragStartYRef = useRef(0)
  const draggedClipIndexRef = useRef(null)
  const timerForClipMovingRef = useRef(0)

  const selectedClipRef = useRef(null)
  const didDragClipRef = useRef(false)
  const videoClipRefs = useRef([])
  // Keep thumbnail refs stable during playhead-only renders; scroll changes recheck visibility.
  const clipCanvasElementsRef = useRef(new WeakMap())

  const isAdjustingClipRef = useRef(false)
  const adjustingClipIndexRef = useRef(null)
  const clipHandleRef = useRef(null)

  const exportCanvasRef = useRef(null)

  const isPlayingRef = useRef(false)

  const audioBuffersOfFilesRef = useRef(new Map())
  const audioPlaybackRequestRef = useRef(0)
  const frameRenderRequestRef = useRef(0)
  

  const audioClipRefs = useRef([])
  const selectedAudioClipRef = useRef(null)
  const isDraggingAudioClipRef = useRef(false)
  const audioClipInteractionRef = useRef(null)

  const audioClipElementsRef = useRef(new WeakMap())

  useLayoutEffect(() => {
    const renderMs = performance.now() - renderStartedAtRef.current
    if (renderMs > 100) console.warn('[editor] slow render/commit', { renderMs: Math.round(renderMs), time: currentTimeRef.current, videoClips: videoClips.length })
  })

  useEffect(() => {
    let lastTick = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delayMs = now - lastTick - 100
      if (delayMs > 100) console.warn('[editor] main-thread stall', { delayMs: Math.round(delayMs), time: currentTimeRef.current })
      lastTick = now
    }, 100)
    return () => clearInterval(timer)
  }, [])

  function handleTestFileChange(event) {
    let file = event.target.files[0]
    if (file) {
      console.log('Selected file:', file.name)
      setTestFile(file)
    }
  }

  function handleTestButtonClick() {
    if (testFile && canvasRef.current) {
      let ctx = canvasRef.current.getContext('2d')
      setCanvasSize(ctx, 640, 480)
      drawFrameOnCanvas(testFile, testFrame, ctx)
    }
  }

  function handleExport() {
    if (!videoClips.length) {
      window.alert('Add a video clip before exporting.')
      return
    }
    const exportClips = videoClips.map(clip => {
      return { ...clip, frameRate: framesOfFilesRef.current[clip.file.name].frameRate }
    })
    const exportAudioClips = audioClips.map(clip => ({ ...clip, chunks: audioBuffersOfFilesRef.current.get(clip.file) }))
    exportToMp4(Math.max(0, ...videoClips.map(clip => clip.endTimeOnTimeline), ...audioClips.map(clip => clip.endTimeOnTimeline)), projectFrameRateRef.current, exportClips, exportAudioClips, exportCanvasRef.current, projectWidthRef.current, projectHeightRef.current)
  }

  function handleTestFrameChange(event) {
    let frame = parseFloat(event.target.value)
    if (!isNaN(frame)) {
      setTestFrame(frame)
    }
  }

  async function handleEditFileInput(event) {
    
    let file = event.target.files[0]
    
    if (file) {
      filesRef.current.push(file)
      let fileDetails = await getFileDetails(file, null)
      
      framesOfFilesRef.current[file.name] = { frameRate: fileDetails.frameRate }
      setFileDetails(prevDetails => [...prevDetails, fileDetails])
      console.log('File details:', fileDetails)
    }
  }
  

  useEffect(() => {
    if (page !== "edit") return
    filesRef.current.forEach((file, index) => {
      const canvas = fileCanvasRefs.current[index]
      if (canvas) drawFrameOnCanvas(file, 0, canvas.getContext('2d'))
    })
  }, [fileDetails, page])

  useEffect(() => {
    setDuration(Math.max(window.innerWidth * 0.9 / pixelsPerSecond, ...videoClips.map(clip => clip.endTimeOnTimeline)))
  }, [videoClips, pixelsPerSecond])

  useEffect(() => {
    window.setInterval(() => {
      timerRef.current += 20;
    }, 20);
  }, []);


  function timelineBarClickStart(event) {
    isDraggingRef.current = true
  }

  function timelineBarClickEnd(event) {
    isDraggingRef.current = false
  }

  function getTimelineScrollLeft() {
    const innerTracksContainer = document.querySelector('.innerTracksContainer')
    return innerTracksContainer ? innerTracksContainer.scrollLeft : 0
  }

  function getTimeAtTimelineX(timelineX) {
    const frameRate = projectFrameRateRef.current
    return Math.round((Math.max(0, timelineX) / pixelsPerSecond) * frameRate) / frameRate
  }

  function seekToTime(time) {
    currentTimeRef.current = time
    setCurrentTimeState(time)
    if (isPlayingRef.current) {
      playbackTimelineTimeRef.current = time
      playbackAudioTimeRef.current = getAudioPlaybackTime()
      scheduleAudioForPlayback()
    }
  }

  function handleTimelineClick(event) {
    const offsetX = window.innerWidth * 0.1
    console.log('Timeline clicked at position:', event.clientX)
    let clickX = Math.max(0, event.clientX - offsetX + getTimelineScrollLeft())
    console.log('Click X position:', clickX)
    seekToTime(getTimeAtTimelineX(clickX))
  }

  useEffect(() => {
    document.addEventListener('mousedown', (event) => {
      if (event.target.classList.contains('timelineCurrentTime')) {
        isDraggingRef.current = true
        startXRef.current = event.clientX
      }
    })
    
    document.addEventListener('mouseup', (event) => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false
        const offsetX = window.innerWidth * 0.1
        endXRef.current = Math.max(0, event.clientX - offsetX + getTimelineScrollLeft())
        const time = getTimeAtTimelineX(endXRef.current)
        console.log('current time: ' + time)
        seekToTime(time)
        timerRef.current = 0
      }
    })

    document.addEventListener('mousemove', (event) => {
      if (isDraggingRef.current && timerRef.current >= 20) {
        const offsetX = window.innerWidth * 0.1
        const maxX = window.innerWidth - offsetX
        if (event.clientX <= offsetX) {
          endXRef.current = getTimelineScrollLeft()
        } else if (event.clientX >= window.innerWidth) {
          endXRef.current = maxX + getTimelineScrollLeft()
        } else {
          endXRef.current = event.clientX - offsetX + getTimelineScrollLeft()
        }
        seekToTime(getTimeAtTimelineX(endXRef.current))
        timerRef.current = 0

        
      }
    })

    while (isDraggingRef.current) {
      //if its close to the edge and theres scrollable content, scroll the timeline
      let playHeadPosition = currentTimeRef.current * pixelsPerSecond - getTimelineScrollLeft()
      const offsetX = window.innerWidth * 0.1
      let isDragging = isDraggingRef.current
      if (isDragging) {
        if (playHeadPosition <= offsetX + 50) {
          const innerTracksContainer = document.querySelector('.innerTracksContainer')
          if (innerTracksContainer && innerTracksContainer.scrollLeft > 0) {
            innerTracksContainer.scrollLeft -= 10
          }
        } else if (playHeadPosition >= window.innerWidth - 50) {
          const innerTracksContainer = document.querySelector('.innerTracksContainer')
          if (innerTracksContainer && innerTracksContainer.scrollLeft < innerTracksContainer.scrollWidth - innerTracksContainer.clientWidth) {
            innerTracksContainer.scrollLeft += 10
          }
        }
      }
    }


    document.addEventListener('keydown', (event) => {
      // Preview frames are project-frame-synced, so half-frame steps repeat images.
      if (event.key === 'ArrowLeft') {
        seekToTime(Math.max(0, currentTimeRef.current - 1 / projectFrameRateRef.current))
      } else if (event.key === 'ArrowRight') {
        seekToTime(currentTimeRef.current + 1 / projectFrameRateRef.current)
      }
    })
  }, [])

  async function handleVideoDrop(event) {
    event.preventDefault()
    let fileIndex = event.dataTransfer.getData('text/plain')
    let file = filesRef.current[fileIndex]
    let dropFileDetails = fileDetails[fileIndex]
    if (!file || !dropFileDetails) return
    const innerTracksContainer = event.currentTarget.closest('.innerTracksContainer')
    const timelineXScrollPx = innerTracksContainer.scrollLeft
    const dropX = event.clientX - innerTracksContainer.getBoundingClientRect().left

    //get audio
    await handleAudioOfVideoAdd(file)

    //debug
    let allFileDetails = fileDetails.map((details, index) => {
      return {
        index: index,
        name: details.name,
        size: details.size,
        type: details.type,
        lastModified: details.lastModified,
        frameRate: details.frameRate,
        duration: details.duration,
        time_added: details.time_added
      }
    })
    console.log('All file details:', allFileDetails)
    console.log('Dropped file details:', dropFileDetails)
    // end debug

    
    let clipDuration = dropFileDetails.duration
    let startTimeOnTimeline = (dropX + timelineXScrollPx) / pixelsPerSecond
    let endTimeOnTimeline = startTimeOnTimeline + clipDuration
    let insideClipStartTime = 0;
    let insideClipEndTime = clipDuration;

    //check if any clip is overlapping at any point
    const overlaps = (clip) => startTimeOnTimeline < clip.endTimeOnTimeline && endTimeOnTimeline > clip.startTimeOnTimeline
    let isOverlapping = videoClips.some(overlaps)
    if (isOverlapping && file) {
      //check all existing tracks for available space
      let availableTrackIndex = -1;
      for (let i = 0; i < videoTrackCount.current; i++) {
        let isTrackOverlapping = videoClips.some((clip) => clip.trackIndex === i && overlaps(clip))
        if (!isTrackOverlapping) {
          availableTrackIndex = i;
          break;
        }
      }
      if (availableTrackIndex === -1) {
        //no available track, add a new track
        videoTrackCount.current += 1;
        setVideoTrackCountState(videoTrackCount.current)
        availableTrackIndex = videoTrackCount.current - 1;
        console.log('No available track, adding new track. New video track count:', videoTrackCount.current);
      }
      let newClip = {
        title: file.name,
        duration: clipDuration,
        sourceDuration: clipDuration,
        startTimeOnTimeline: startTimeOnTimeline,
        endTimeOnTimeline: endTimeOnTimeline,
        insideClipStartTime: insideClipStartTime,
        insideClipEndTime: insideClipEndTime,
        file: file,
        trackIndex: availableTrackIndex,
        type: 'video',
        expandableLeft: false,
        expandableRight: false,
      }

      if (endTimeOnTimeline > duration) {
        let projectDuration = endTimeOnTimeline;
        setDuration(projectDuration);
        console.log('Project duration updated to:', projectDuration);
      }
      console.log('Dropped file:', file.name, 'at start time:', startTimeOnTimeline, 's, end time:', endTimeOnTimeline, 's, on track index:', availableTrackIndex)
      setVideoClips(prevClips => [...prevClips, newClip])
    } else if (file) {
      console.log('duration:', clipDuration)
      console.log('Dropped file:', file.name, 'at start time:', startTimeOnTimeline, 's, end time:', endTimeOnTimeline, 's')
      if (endTimeOnTimeline > duration) {
        let projectDuration = endTimeOnTimeline;
        setDuration(projectDuration)
        console.log('Project duration updated to:', projectDuration)
      }
      let availableTrackIndex = -1
      //find the lowest available track index for the new clip
      for (let i = 0; i < videoTrackCount.current; i++) {
        let isTrackOverlapping = videoClips.some((clip) => clip.trackIndex === i && overlaps(clip))
        console.error('isTrackOverlapping for track index', i, ':', isTrackOverlapping)
        if (!isTrackOverlapping) {
          console.log('Available track index found:', i)
          availableTrackIndex = i
          break
        }
      }
      // if no available track index found, add a new track
      if (availableTrackIndex === -1) {
        videoTrackCount.current += 1
        setVideoTrackCountState(videoTrackCount.current)
        console.log('New video track added:', videoTrackCount.current - 1)
        availableTrackIndex = videoTrackCount.current - 1
      }
      let newClip = {
        title: file.name,
        duration: clipDuration,
        sourceDuration: clipDuration,
        startTimeOnTimeline: startTimeOnTimeline,
        endTimeOnTimeline: endTimeOnTimeline,
        insideClipStartTime: insideClipStartTime,
        insideClipEndTime: insideClipEndTime,
        file: file,
        trackIndex: availableTrackIndex,
        type: 'video',
        expandableLeft: false,
        expandableRight: false,
      }
      console.log('Dropped file:', file.name, 'at start time:', startTimeOnTimeline, 's, end time:', endTimeOnTimeline, 's')
      setVideoClips(prevClips => [...prevClips, newClip])
    }
    if (audioBuffersOfFilesRef.current.get(file)?.length) {
      let availableTrackIndex = -1
      //find the lowest available track index for the new clip
      for (let i = 0; i < audioTrackCount.current; i++) {
        let isTrackOverlapping = audioClips.some((clip) => clip.trackIndex === i && overlaps(clip))
        console.error('isTrackOverlapping for track index', i, ':', isTrackOverlapping)
        if (!isTrackOverlapping) {
          console.log('Available audio track index found:', i)
          availableTrackIndex = i
          break
        }
      }
      // if no available track index found, add a new track
      if (availableTrackIndex === -1) {
        audioTrackCount.current += 1
        setAudioTrackCountState(audioTrackCount.current)
        console.log('New audio track added:', audioTrackCount.current - 1)
        availableTrackIndex = audioTrackCount.current - 1
      }
      setAudioClips(prevClips => [...prevClips, {
        title: file.name,
        duration: clipDuration,
        sourceDuration: clipDuration,
        startTimeOnTimeline,
        endTimeOnTimeline,
        insideClipStartTime,
        insideClipEndTime,
        file,
        trackIndex: availableTrackIndex,
        type: 'audio',
      }])
    }
  }

  async function displayFrameAtCurrentTime(renderRequest) {
    let canvasSize = getCanvasSize(editCanvasRef.current)
    const previewArea = editCanvasRef.current.parentElement
    const areaBounds = previewArea.getBoundingClientRect()
    const canvasBounds = editCanvasRef.current.getBoundingClientRect()
    const maxHeight = areaBounds.bottom - canvasBounds.top
    const width = Math.floor(Math.min(previewArea.clientWidth, maxHeight / multiplierToGetToHeightFromWidth))
    const height = Math.floor(width * multiplierToGetToHeightFromWidth)
    if (canvasSize.width !== width || canvasSize.height !== height) {
      let ctx = editCanvasRef.current.getContext('2d')
      setCanvasSize(ctx, width, height)
    }
    if (videoClips.length === 0) return;
    const previewTime = currentTimeRef.current
    let clipToDisplay = videoClips.find((clip) => previewTime >= clip.startTimeOnTimeline && previewTime < clip.endTimeOnTimeline)
    let multipleClips = false
    // check if multiple clips are overlapping at current time
    let overlappingClips = videoClips.filter((clip) => previewTime >= clip.startTimeOnTimeline && previewTime < clip.endTimeOnTimeline)
    if (overlappingClips.length > 1) {
      multipleClips = true
    }
    const frameCanvas = document.createElement('canvas')
    frameCanvas.width = width
    frameCanvas.height = height
    const frameCtx = frameCanvas.getContext('2d')
    if (!multipleClips && clipToDisplay) {
      let fileFromFiles = clipToDisplay ? clipToDisplay.file : null
      if (clipToDisplay) {
        let timeInClip = previewTime - clipToDisplay.startTimeOnTimeline + clipToDisplay.insideClipStartTime;
        timeInClip = timeSyncedWithFrameRate(timeInClip)
        
        let ctx = frameCtx
        let framesOfFile = framesOfFilesRef.current[fileFromFiles.name]
        if (framesOfFile) {
          let frameIndex = Math.floor(timeInClip * framesOfFile.frameRate)
          await drawFrameAtIndex(fileFromFiles, frameIndex, framesOfFile.frameRate, ctx, () => renderRequest === frameRenderRequestRef.current)
        } else {
          console.error('No cached frames found for file:', fileFromFiles.name)
          // draw text that says "The file is still loading, please wait..." on the canvas with white background
          ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.fillStyle = 'black';
          ctx.font = '20px Arial';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('The file is still loading, please wait...', ctx.canvas.width / 2, ctx.canvas.height / 2);
        }
      } 
    } else if (multipleClips) {
      //loop trough all overlapping clips and draw from the lowest track index to the highest track index
      let overlappingClipsSorted = overlappingClips.sort((a, b) => a.trackIndex - b.trackIndex)
      let ctx = frameCtx
      for (let i = 0; i < overlappingClipsSorted.length; i++) {
        let clip = overlappingClipsSorted[i]
        let fileFromFiles = clip ? clip.file : null
        if (clip) {
          let timeInClip = previewTime - clip.startTimeOnTimeline + clip.insideClipStartTime;
          timeInClip = timeSyncedWithFrameRate(timeInClip)
          let framesOfFile = framesOfFilesRef.current[fileFromFiles.name]
          if (framesOfFile) {
            let frameIndex = Math.floor(timeInClip * framesOfFile.frameRate)
            await drawFrameAtIndex(fileFromFiles, frameIndex, framesOfFile.frameRate, ctx, () => renderRequest === frameRenderRequestRef.current, false, i === 0)
          } else {
            console.log('No cached frames found for file:', fileFromFiles.name)
            // draw text that says "The file is still loading, please wait..." on the canvas
            ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
            ctx.fillStyle = 'black';
            ctx.font = '20px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('The file is still loading, please wait...', ctx.canvas.width / 2, ctx.canvas.height / 2);
          }
        }
      }
    } else {
      //clear canvas if no clip is at current time
      frameCtx.clearRect(0, 0, width, height)
    }
    if (renderRequest !== frameRenderRequestRef.current) return
    const previewCtx = editCanvasRef.current.getContext('2d')
    previewCtx.clearRect(0, 0, width, height)
    if (overlappingClips.length) previewCtx.drawImage(frameCanvas, 0, 0)
  }

  useLayoutEffect(() => {
    const renderRequest = ++frameRenderRequestRef.current
    const scheduledAt = performance.now()
    const animationFrame = requestAnimationFrame(() => {
      const delayMs = performance.now() - scheduledAt
      if (delayMs > 100) console.warn('[preview] delayed animation frame', { delayMs: Math.round(delayMs), time: currentTimeRef.current })
      displayFrameAtCurrentTime(renderRequest).catch(error => console.error('Could not display video frame:', error))
    })
    return () => cancelAnimationFrame(animationFrame)
  }, [currentTimeRef.current, videoClips]);

  function timeSyncedWithFrameRate(time) {
    let frameRate = projectFrameRateRef.current
    let leftover = time % (1 / frameRate)
    return time - leftover
  }

  async function scheduleAudioForPlayback() {
    const request = ++audioPlaybackRequestRef.current
    stopAudioPlayback()
    const playbackStart = await resumeAudioPlayback()
    if (request !== audioPlaybackRequestRef.current) return
    const playhead = currentTimeRef.current
    playbackAudioTimeRef.current = playbackStart
    playbackTimelineTimeRef.current = playhead
    playbackClockReadyRef.current = true
    const clips = audioClipsRef.current.map(clip => ({
      clip,
      chunks: audioBuffersOfFilesRef.current.get(clip.file),
    })).filter(({ clip, chunks }) => chunks?.length && Math.max(playhead, clip.startTimeOnTimeline) < clip.endTimeOnTimeline)
    await Promise.all(clips.map(({ clip, chunks }) => {
      if (request !== audioPlaybackRequestRef.current) return
      const timelineStart = Math.max(playhead, clip.startTimeOnTimeline)
      const sourceStart = clip.insideClipStartTime + timelineStart - clip.startTimeOnTimeline
      return playAudioBufferChunks(chunks, sourceStart, clip.insideClipEndTime, timelineStart - playhead, playbackStart)
    }))
  }

  async function handlePlay() {
    if (playTimerRef.current || isPlayingRef.current) return
    isPlayingRef.current = true
    playbackClockReadyRef.current = false
    const startTime = currentTimeRef.current
    const startTimestamp = performance.now()
    playTimerRef.current = setInterval(() => {
      const time = playbackClockReadyRef.current
        ? playbackTimelineTimeRef.current + getAudioPlaybackTime() - playbackAudioTimeRef.current
        : startTime + (performance.now() - startTimestamp) / 1000
      currentTimeRef.current = Math.min(duration, time)
      setCurrentTimeState(currentTimeRef.current)
      // if playhead near the right edge of the timeline and scroll available scroll the timeline to the right
      let offsetX = window.innerWidth * 0.1
      let playHeadPosition = currentTimeRef.current * pixelsPerSecond - getTimelineScrollLeft()
      // console.log('playHeadPosition:', playHeadPosition, 'timelineScrollLeft:', timelineScrollLeft, 'currentTime:', currentTimeRef.current)
      if (playHeadPosition >= window.innerWidth - offsetX - 50) {
        const innerTracksContainer = document.querySelector('.innerTracksContainer')
        if (innerTracksContainer && innerTracksContainer.scrollLeft < innerTracksContainer.scrollWidth - innerTracksContainer.clientWidth) {
          innerTracksContainer.scrollLeft += 10
        }
      }
      // if at the end of the timeline, stop playing
      if (currentTimeRef.current >= duration) {
        handlePause()
      }
    }, 1000 / projectFrameRateRef.current)
    try {
      await scheduleAudioForPlayback()
    } catch (error) {
      console.error('Could not schedule audio playback:', error)
      handlePause()
    }
  }

  function handlePause() {
    isPlayingRef.current = false
    playbackClockReadyRef.current = false
    audioPlaybackRequestRef.current++
    stopAudioPlayback()
    if (playTimerRef.current) {
      clearInterval(playTimerRef.current)
      playTimerRef.current = null
    }
  } 

  function clipCanvasHandler(clip, clipIndex) {
    let clipDuration = clip.duration
    let clipWidth = clipDuration * pixelsPerSecond
    let canvasHeight = window.innerHeight * 0.07
    let canvasWidth = canvasHeight / multiplierToGetToHeightFromWidth
    let frameRate = framesOfFilesRef.current[clip.file.name]?.frameRate
    const cacheKey = [clipIndex, clipWidth, canvasHeight, canvasWidth, frameRate, timelineScrollLeft].join(':')
    const cached = clipCanvasElementsRef.current.get(clip)
    if (cached?.key === cacheKey) return cached.element

    let fullCanvases = Math.floor(clipWidth / canvasWidth)
    let partialCanvasWidth = canvasWidth 
    let totalCanvases = fullCanvases + (partialCanvasWidth > 0 ? 1 : 0)
    let canvases = []
    // if frames are not cached yet, return a loading canvas
    if (!frameRate) {
      let loadingCanvas = (<canvas key={0} width={clipWidth} height={canvasHeight} ref={(el) => {
        if (el) {
          let ctx = el.getContext('2d')
          setCanvasSize(ctx, clipWidth, canvasHeight)
          ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.fillStyle = 'black';
          ctx.font = '20px Arial';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('Loading...', ctx.canvas.width / 2, ctx.canvas.height / 2);
        }
      }}></canvas>)
      canvases.push(loadingCanvas)
      const element = (
        <div key={clipIndex} className='clipCanvasContainer' style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', minHeight: canvasHeight, width: clipWidth }}>
          {canvases.map((canvas, index) => (
            <div key={index} className='clipCanvasWrapper' style={{ width: canvas.props.width, height: canvas.props.height }}>
              {canvas}
            </div>
          ))}
        </div>
      )
      clipCanvasElementsRef.current.set(clip, { key: cacheKey, element })
      return element
    }
    //find timestamps of canvases
    let timestamps = []
    for (let i = 0; i < totalCanvases; i++) {
      let timestamp = clip.insideClipStartTime + (i / totalCanvases) * clip.duration
      let frameIndex = Math.floor(timestamp * frameRate)
      timestamps.push(frameIndex)
    }
    for (let i = 0; i < totalCanvases; i++) {
      let width = (i === totalCanvases - 1 && partialCanvasWidth > 0) ? partialCanvasWidth : canvasWidth 
      let canvas = (<canvas key={i} width={width} height={canvasHeight} ref={(el) => {
        if (el) {
          const bounds = el.getBoundingClientRect()
          const timelineBounds = el.closest('.innerTracksContainer')?.getBoundingClientRect()
          if (bounds.right < (timelineBounds?.left ?? 0) || bounds.left > (timelineBounds?.right ?? window.innerWidth)) return
          let frameIndex = timestamps[i]
          if (el.width !== Math.floor(width) || el.height !== Math.floor(canvasHeight)) {
            let ctx = el.getContext('2d')
            setCanvasSize(ctx, width, canvasHeight)
            delete el.dataset.frameIndex
          }
          if (el.dataset.frameIndex !== String(frameIndex) && el.dataset.requestedFrameIndex !== String(frameIndex)) {
            const requestedFrameIndex = String(frameIndex)
            el.dataset.requestedFrameIndex = requestedFrameIndex
            drawFrameAtIndex(clip.file, frameIndex, frameRate, el.getContext('2d'), () => el.dataset.requestedFrameIndex === requestedFrameIndex)
              .then(drawn => { if (drawn) el.dataset.frameIndex = requestedFrameIndex })
              .catch(error => console.error('Could not draw clip thumbnail:', error))
              .finally(() => { if (el.dataset.requestedFrameIndex === requestedFrameIndex) delete el.dataset.requestedFrameIndex })
          }
        }
      }}></canvas>)
      canvases.push(canvas)
    }

    const element = (
      <div key={clipIndex} className='clipCanvasContainer' style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', minHeight: canvasHeight, width: clipWidth }}>
        {canvases.map((canvas, index) => (
          <div key={index} className='clipCanvasWrapper' style={{ width: canvas.props.width, height: canvas.props.height }}>
            {canvas}
          </div>
        ))}
      </div>
    )
    clipCanvasElementsRef.current.set(clip, { key: cacheKey, element })
    return element
  }


  function audioCanvasHandler(clip, clipIndex) {
    let clipDuration = clip.duration
    let clipWidth = clipDuration * pixelsPerSecond
    let canvasHeight = window.innerHeight * 0.07
    let canvasWidth = clipWidth
    const cacheKey = [clipIndex, clipWidth, canvasHeight, canvasWidth].join(':')
    const cached = audioClipElementsRef.current.get(clip)
    if (cached?.key === cacheKey) return cached.element

    let chunks = audioBuffersOfFilesRef.current.get(clip.file)
    let peaks = new Float32Array(Math.ceil(clipWidth))
    for (let chunk of chunks) {
      let audio = chunk.buffer.getChannelData(0)
      let step = Math.ceil(chunk.buffer.sampleRate / pixelsPerSecond)
      for (let j = 0; j < audio.length; j += step) {
        let x = Math.floor((chunk.timestamp + j / chunk.buffer.sampleRate - clip.insideClipStartTime) * pixelsPerSecond)
        if (x >= 0 && x < peaks.length) {
          for (let k = j; k < Math.min(j + step, audio.length); k++) {
            peaks[x] = Math.max(peaks[x], Math.abs(audio[k]))
          }
        }
      }
    }

    let canvas = (<canvas key={clipIndex} width={clipWidth} height={canvasHeight} ref={(el) => {
      if (el) {
        let waveformBgColor = '#aecaff'
        let waveformColor = '#6071bf'
        let ctx = el.getContext('2d')
        setCanvasSize(ctx, clipWidth, canvasHeight)
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.fillStyle = waveformBgColor;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.strokeStyle = waveformColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < peaks.length; i++) {
          let amplitude = peaks[i] * canvasHeight / 2
          ctx.moveTo(i, canvasHeight / 2 - amplitude)
          ctx.lineTo(i, canvasHeight / 2 + amplitude)
        }
        ctx.stroke()
      }
    }}></canvas>)

    const element = (
      <div key={clipIndex} className='audioClipContainer' style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', minHeight: canvasHeight, width: clipWidth }}>
        <div className='audioClipWrapper' style={{ width: canvasWidth, height: canvasHeight }}>
          {canvas}
        </div>
      </div>
    )
    audioClipElementsRef.current.set(clip, { key: cacheKey, element })
    return element
  }




  // monitor for mouse events on clipCanvasWrapper
  // and if mouse is down and moving update the clips start time by the amount it moved
  // and update the clips end time by the same amount
  useEffect(() => {

    let lastPointerX = 0

    const handleMouseDown = (event) => {
      let target = event.target
      if (!target.closest('.clipCanvasWrapper')) return
      let clipWrapper = target.closest('.videoClipWrapper')
      if (clipWrapper !== null) {
        console.log('Mouse down event:', event)
        isDraggingClipRef.current = true
        didDragClipRef.current = false
        draggedClipIndexRef.current = Number(clipWrapper.dataset.clipIndex)
        let timeLineScrollLeft = getTimelineScrollLeft()
        lastPointerX = event.clientX
        clipDragStartXRef.current = event.clientX + timeLineScrollLeft
        clipDragStartYRef.current = event.clientY
      }
    }

    const handleMouseMove = (event) => {
      lastPointerX = event.clientX
      if (isDraggingClipRef.current && timerForClipMovingRef.current >= 40) {
        timerForClipMovingRef.current = 0
        let timeLineScrollLeft = getTimelineScrollLeft()
        let dragDeltaY = event.clientY - clipDragStartYRef.current
        let dragDeltaX = event.clientX + timeLineScrollLeft - clipDragStartXRef.current
        if (dragDeltaX === 0 && Math.abs(dragDeltaY) <= window.innerHeight * 0.06) return

        let dragDeltaTime = dragDeltaX / pixelsPerSecond
        if (dragDeltaX !== 0 && !didDragClipRef.current) {
          if (selectedAudioClipRef.current !== null) {
            audioClipRefs.current[selectedAudioClipRef.current].querySelector('.clipSelectionBorder').style.display = 'none'
            selectedAudioClipRef.current = null
          }
          if (selectedClipRef.current !== null) videoClipRefs.current[selectedClipRef.current].querySelector('.clipSelectionBorder').style.display = 'none'
          selectedClipRef.current = draggedClipIndexRef.current
          videoClipRefs.current[selectedClipRef.current].querySelector('.clipSelectionBorder').style.display = 'block'
          didDragClipRef.current = true
        }
        setVideoClips(prevClips => {
          return prevClips.map((clip, index) => {
              if (index === draggedClipIndexRef.current) {
                if (dragDeltaTime === 0) return clip
                let newStartTime = clip.startTimeOnTimeline + dragDeltaTime
                let newEndTime = clip.endTimeOnTimeline + dragDeltaTime
                // check if new start time is less than 0
                if (newStartTime < 0) {
                  newStartTime = 0
                  newEndTime = newStartTime + (clip.endTimeOnTimeline - clip.startTimeOnTimeline)
                }
                return { ...clip, startTimeOnTimeline: newStartTime, endTimeOnTimeline: newEndTime }
              }
              return clip
          })
        })
        clipDragStartXRef.current = event.clientX + timeLineScrollLeft

        // if the clip is dragged too far up or down consider moving to another track
        console.log('dragDeltaY:', dragDeltaY, 'window.innerHeight * 0.06:', window.innerHeight * 0.06)
        if (dragDeltaY > window.innerHeight * 0.06 || dragDeltaY < -window.innerHeight * 0.06) {
          // check if there is a track above or below to move to
          if (dragDeltaY > 0) {
            // moving down, check if there is a track below
            let currentTrackIndex = videoClipsRef.current[draggedClipIndexRef.current].trackIndex
            if (currentTrackIndex > 0) {
              // move clip to track below
              setVideoClips(prevClips => {
                return prevClips.map((clip, index) => {
                  if (index === draggedClipIndexRef.current) {
                    return { ...clip, trackIndex: currentTrackIndex - 1 }
                  }
                  return clip
                })
              })
              clipDragStartYRef.current = event.clientY
            }
          } else {
            // moving up, check if there is a track above
            let currentTrackIndex = videoClipsRef.current[draggedClipIndexRef.current].trackIndex
            if (currentTrackIndex < videoTrackCount.current - 1) {
              // move clip to track above
              setVideoClips(prevClips => {
                return prevClips.map((clip, index) => {
                  if (index === draggedClipIndexRef.current) {
                    return { ...clip, trackIndex: currentTrackIndex + 1 }
                  }
                  return clip
                })
              })
              clipDragStartYRef.current = event.clientY
            }
            // if there is no track above, add a new track above and move the clip to it
            if (currentTrackIndex === videoTrackCount.current - 1) {
              videoTrackCount.current += 1
              setVideoTrackCountState(videoTrackCount.current)
              setVideoClips(prevClips => {
                return prevClips.map((clip, index) => {
                  if (index === draggedClipIndexRef.current) {
                    return { ...clip, trackIndex: videoTrackCount.current - 1 }
                  }
                  return clip
                })
              })
              clipDragStartYRef.current = event.clientY
            }
          }
        }
      }
    }

    const handleAutoScroll = () => {
      const container = document.querySelector('.innerTracksContainer')
      if (!container) return
      const bounds = container.getBoundingClientRect()
      const previousScrollLeft = container.scrollLeft
      if (lastPointerX < bounds.left + 40) {
        container.scrollLeft -= Math.min(10, bounds.left + 40 - lastPointerX)
      } else if (lastPointerX > bounds.right - 40) {
        container.scrollLeft += Math.min(10, lastPointerX - bounds.right + 40)
      }
      const scrollDelta = container.scrollLeft - previousScrollLeft
      if (!scrollDelta) return
      const deltaTime = scrollDelta / pixelsPerSecond
      setVideoClips(clips => clips.map((clip, index) => {
        if (index !== draggedClipIndexRef.current) return clip
        const startTimeOnTimeline = Math.max(0, clip.startTimeOnTimeline + deltaTime)
        const delta = startTimeOnTimeline - clip.startTimeOnTimeline
        return { ...clip, startTimeOnTimeline, endTimeOnTimeline: clip.endTimeOnTimeline + delta }
      }))
      clipDragStartXRef.current += scrollDelta
    }

    let autoScrollElapsed = 0
    let timer = setInterval(() => {
      if (isDraggingClipRef.current) {
        timerForClipMovingRef.current += 20
        autoScrollElapsed += 20
        if (autoScrollElapsed >= 40) {
          autoScrollElapsed = 0
          handleAutoScroll()
        }
      } else {
        autoScrollElapsed = 0
      }
    }, 20)

    const handleMouseUp = (event) => {
      const draggedClipIndex = draggedClipIndexRef.current
      if (isDraggingClipRef.current) {
        isDraggingClipRef.current = false
      }
      draggedClipIndexRef.current = null
      if (draggedClipIndex === null) return

      //check if overlapping clips after move
      setVideoClips(prevClips => {
        return prevClips.map((clip, index) => {
          if (index === draggedClipIndex) {
            let newStartTime = clip.startTimeOnTimeline
            let newEndTime = clip.endTimeOnTimeline
            let clipDuration = clip.endTimeOnTimeline - clip.startTimeOnTimeline
            let overlappingClip = prevClips.find((otherClip, otherIndex) => {
              if (otherIndex === index) return false
              if (otherClip.trackIndex !== clip.trackIndex) return false
              return newStartTime < otherClip.endTimeOnTimeline && newEndTime > otherClip.startTimeOnTimeline
            })
            if (overlappingClip) {
              //if only partially overlapping, snap to the closest edge of the overlapping clip
              if (newStartTime < overlappingClip.startTimeOnTimeline && newEndTime < overlappingClip.endTimeOnTimeline) {
                //snap to the left edge of the overlapping clip
                newEndTime = overlappingClip.startTimeOnTimeline
                newStartTime = newEndTime - clipDuration
              } else if (newStartTime > overlappingClip.startTimeOnTimeline && newEndTime > overlappingClip.endTimeOnTimeline) {
                //snap to the right edge of the overlapping clip
                newStartTime = overlappingClip.endTimeOnTimeline
                newEndTime = newStartTime + clipDuration
              } else {
                //if fully overlapping find next open track or if none create one and move the clip to that track
                let availableTrackIndex = -1
                for (let i = clip.trackIndex + 1; i < videoTrackCount.current; i++) {
                  let isTrackOverlapping = prevClips.some((otherClip, otherIndex) => {
                    if (otherIndex === index) return false
                    if (otherClip.trackIndex !== i) return false
                    return newStartTime < otherClip.endTimeOnTimeline && newEndTime > otherClip.startTimeOnTimeline
                  })
                  if (!isTrackOverlapping) {
                    availableTrackIndex = i
                    break
                  }
                }
                if (availableTrackIndex === -1) {
                  //no available track, add a new track
                  videoTrackCount.current += 1
                  setVideoTrackCountState(videoTrackCount.current)
                  availableTrackIndex = videoTrackCount.current - 1
                }
                return { ...clip, trackIndex: availableTrackIndex }
              }
              return { ...clip, startTimeOnTimeline: newStartTime, endTimeOnTimeline: newEndTime }
            }
          }
          return clip
        })
      })
    }

    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      clearInterval(timer)
    }
  }, [pixelsPerSecond])

  //handle clip selection and deselection
  function handleClipClick(event, clip) {
    if (didDragClipRef.current) {
      didDragClipRef.current = false
      return
    }
    //check clip type
    if (clip.type === 'video') {
      //clip is video
      handleVideoClipClick(clip)
    } else if (clip.type === 'audio') {
      //clip is audio
    } else {
      console.error('Unknown clip type:', clip.type)
    }
  }

  function handleVideoClipClick(clip) {
    console.log('Video clip clicked:', clip.title)
    if (selectedAudioClipRef.current !== null) {
      audioClipRefs.current[selectedAudioClipRef.current].querySelector('.clipSelectionBorder').style.display = 'none'
      selectedAudioClipRef.current = null
    }
    let indexOfGivenClip = videoClips.indexOf(clip)
    if (selectedClipRef.current === indexOfGivenClip) {
      //remove highlight
      let clipIndex = selectedClipRef.current
      console.log('Deselecting clip at index:', clipIndex)
      videoClipRefs.current[clipIndex].querySelector('.clipSelectionBorder').style.display = 'none'
      console.log(videoClipRefs.current)
      //deselect clip
      selectedClipRef.current = null
    } else if (selectedClipRef.current !== indexOfGivenClip && selectedClipRef.current !== null) {
      console.log('selectedClipRef.current:', selectedClipRef.current, 'indexOfGivenClip:', indexOfGivenClip)
      //deselect previous clip (and dehighlight ofc) and select new clip
      let previousClipIndex = selectedClipRef.current
      console.log('Deselecting previous clip at index:', previousClipIndex)
      console.log(videoClipRefs.current)
      videoClipRefs.current[previousClipIndex].querySelector('.clipSelectionBorder').style.display = 'none'
      let clipIndex = indexOfGivenClip
      selectedClipRef.current = indexOfGivenClip
      videoClipRefs.current[clipIndex].querySelector('.clipSelectionBorder').style.display = 'block'
      console.log('Selecting new clip at index:', clipIndex)
    } else if (indexOfGivenClip !== -1) {
      //select clip
      selectedClipRef.current = indexOfGivenClip
      //highlight the selected clip in the timeline
      let clipIndex = selectedClipRef.current
      console.log('Selecting clip at index:', clipIndex)
      videoClipRefs.current[selectedClipRef.current].querySelector('.clipSelectionBorder').style.display = 'block'
    } else {
      console.log('Clip not found in videoClips array:', clip)
    }
  }

  function handleCutVideoClip() {
    if (selectedAudioClipRef.current !== null) {
      const index = selectedAudioClipRef.current
      const clip = audioClips[index]
      const cutTime = currentTimeRef.current
      if (cutTime <= clip.startTimeOnTimeline || cutTime >= clip.endTimeOnTimeline) {
        console.log('Cut time is outside of the selected audio clip')
        return
      }
      const cutOffset = cutTime - clip.startTimeOnTimeline
      const firstClip = { ...clip, endTimeOnTimeline: cutTime, duration: cutOffset, insideClipEndTime: clip.insideClipStartTime + cutOffset }
      const secondClip = { ...clip, startTimeOnTimeline: cutTime, duration: clip.endTimeOnTimeline - cutTime, insideClipStartTime: clip.insideClipStartTime + cutOffset }
      setAudioClips(prevClips => {
        const newClips = [...prevClips]
        newClips.splice(index, 1, firstClip, secondClip)
        return newClips
      })
      selectedAudioClipRef.current = null
      return
    }
    //check if a clip is selected
    if (selectedClipRef.current === null) {
      console.log('No clip selected to cut')
      return
    }
    let clipToCut = videoClips[selectedClipRef.current]
    let cutTime = currentTimeRef.current
    //check if cut time is within the clip
    if (cutTime <= clipToCut.startTimeOnTimeline || cutTime >= clipToCut.endTimeOnTimeline) {
      console.log('Cut time is outside of the selected clip')
      return
    }
    //calculate new clips
    let firstClip = { ...clipToCut, endTimeOnTimeline: cutTime, duration: cutTime - clipToCut.startTimeOnTimeline, insideClipEndTime: clipToCut.insideClipStartTime + (cutTime - clipToCut.startTimeOnTimeline) }
    let secondClip = { ...clipToCut, startTimeOnTimeline: cutTime, duration: clipToCut.endTimeOnTimeline - cutTime, insideClipStartTime: clipToCut.insideClipStartTime + (cutTime - clipToCut.startTimeOnTimeline) }
    //replace the original clip with the two new clips
    setVideoClips(prevClips => {
      let newClips = [...prevClips]
      newClips.splice(selectedClipRef.current, 1, firstClip, secondClip)
      return newClips
    })
    //deselect the clip
    selectedClipRef.current = null
  }

  //monitor for click on timeline to deselect clip if clicked outside of any clip but only on the timeline area
  useEffect(() => {
    const handleTimelineClick = (event) => {
      let target = event.target
      if (!target.closest('.videoClipWrapper') && !target.closest('.audioClip') && target.closest('.innerTracksContainer')) {
        //deselect clip
        if (selectedClipRef.current !== null) {
          let clipIndex = selectedClipRef.current
          console.log('Deselecting clip at index:', clipIndex)
          videoClipRefs.current[clipIndex].querySelector('.clipSelectionBorder').style.display = 'none'
          selectedClipRef.current = null
        }
        if (selectedAudioClipRef.current !== null) {
          audioClipRefs.current[selectedAudioClipRef.current].querySelector('.clipSelectionBorder').style.display = 'none'
          selectedAudioClipRef.current = null
        }
      }
    }

    document.addEventListener('mousedown', handleTimelineClick)

    return () => {
      document.removeEventListener('mousedown', handleTimelineClick)
    }
  }, [selectedClipRef.current])

  //monitor for clip handle dragging and resize the clip accordingly
  useEffect(() => {
    const handleMouseDown = (event) => {
      let target = event.target
      let clipHandle = target.closest('.clipHandle')
      if (clipHandle !== null && !clipHandle.closest('.audioClip')) {
        didDragClipRef.current = true
        isAdjustingClipRef.current = true
        adjustingClipIndexRef.current = Number(clipHandle.dataset.clipIndex)
        console.log('clipHandle:', clipHandle.dataset.handle)
        clipHandleRef.current = clipHandle.dataset.handle
      }
    }

    const handleMouseMove = (event) => {
      if (isAdjustingClipRef.current && adjustingClipIndexRef.current !== null) {
        let timeline = document.querySelector('.innerTracksContainer')
        if (!timeline) return
        let targetTime = timeSyncedWithFrameRate((event.clientX - timeline.getBoundingClientRect().left + getTimelineScrollLeft()) / pixelsPerSecond)
        setVideoClips(prevClips => {
          return prevClips.map((clip, index) => {
            if (index === adjustingClipIndexRef.current) {
              let newStartTime = clip.startTimeOnTimeline
              let newEndTime = clip.endTimeOnTimeline
              let newInsideClipStartTime = clip.insideClipStartTime
              let newInsideClipEndTime = clip.insideClipEndTime
              let minDuration = 1 / projectFrameRateRef.current
              let expandableLeft = clip.expandableLeft
              let expandableRight = clip.expandableRight
              if (clipHandleRef.current === 'left') {
                //main logic
                let delta = Math.min(clip.duration - minDuration, Math.max(-Math.min(clip.startTimeOnTimeline, clip.insideClipStartTime), targetTime - clip.startTimeOnTimeline))
                let previousClipEnd = Math.max(0, ...prevClips
                  .filter((otherClip, otherIndex) => otherIndex !== index && otherClip.trackIndex === clip.trackIndex && otherClip.endTimeOnTimeline <= clip.startTimeOnTimeline)
                  .map(otherClip => otherClip.endTimeOnTimeline))
                delta = Math.max(delta, previousClipEnd - clip.startTimeOnTimeline)
                newStartTime += delta
                newInsideClipStartTime += delta
                // Snap to the nearest valid clip edge within 20px seconds.
                let snapThreshold = 3 / pixelsPerSecond
                let snapDistance = snapThreshold
                let snapPosition = null
                prevClips.forEach((otherClip, otherIndex) => {
                  if (otherIndex === index) return
                  let edges = otherClip.trackIndex === clip.trackIndex
                    ? [otherClip.endTimeOnTimeline]
                    : [otherClip.startTimeOnTimeline, otherClip.endTimeOnTimeline]
                  edges.forEach(edge => {
                    let distance = Math.abs(edge - newStartTime)
                    if (edge >= previousClipEnd && edge <= clip.endTimeOnTimeline - minDuration && distance <= snapDistance) {
                      snapDistance = distance
                      snapPosition = edge
                    }
                  })
                })
                if (snapPosition !== null) {
                  newStartTime = snapPosition
                }
                newInsideClipStartTime = clip.insideClipStartTime + newStartTime - clip.startTimeOnTimeline
                expandableLeft = newInsideClipStartTime > 0
              } else if (clipHandleRef.current === 'right') {
                //main logic
                let nextClipStart = Math.min(Infinity, ...prevClips
                  .filter((otherClip, otherIndex) => otherIndex !== index && otherClip.trackIndex === clip.trackIndex && otherClip.startTimeOnTimeline >= clip.endTimeOnTimeline)
                  .map(otherClip => otherClip.startTimeOnTimeline))
                let maxDelta = Math.min((clip.sourceDuration || clip.insideClipEndTime) - clip.insideClipEndTime, nextClipStart - clip.endTimeOnTimeline)
                let delta = Math.max(minDuration - clip.duration, Math.min(maxDelta, targetTime - clip.endTimeOnTimeline))
                newEndTime += delta
                newInsideClipEndTime += delta
                // Snap to the nearest valid clip edge within snapThreshold seconds.
                let snapThreshold = 3 / pixelsPerSecond
                let snapDistance = snapThreshold
                let snapPosition = null
                prevClips.forEach((otherClip, otherIndex) => {
                  if (otherIndex === index) return
                  let edges = otherClip.trackIndex === clip.trackIndex
                    ? [otherClip.startTimeOnTimeline]
                    : [otherClip.startTimeOnTimeline, otherClip.endTimeOnTimeline]
                  edges.forEach(edge => {
                    let distance = Math.abs(edge - newEndTime)
                    if (edge >= clip.startTimeOnTimeline + minDuration && edge <= clip.endTimeOnTimeline + maxDelta && distance <= snapDistance) {
                      snapDistance = distance
                      snapPosition = edge
                    }
                  })
                })
                if (snapPosition !== null) {
                  newEndTime = snapPosition
                }
                newInsideClipEndTime = clip.insideClipEndTime + newEndTime - clip.endTimeOnTimeline
                expandableRight = newInsideClipEndTime < clip.sourceDuration
              }
              return { ...clip, startTimeOnTimeline: newStartTime, endTimeOnTimeline: newEndTime, duration: newEndTime - newStartTime, insideClipStartTime: newInsideClipStartTime, insideClipEndTime: newInsideClipEndTime, expandableLeft: expandableLeft, expandableRight: expandableRight}
            }
            return clip
          })
        })
      }
    }

    const handleMouseUp = (event) => {
      if (isAdjustingClipRef.current) {
        isAdjustingClipRef.current = false
        adjustingClipIndexRef.current = null
        clipHandleRef.current = null
      }
    }

    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [pixelsPerSecond])

  function togglePlayPause() {
    if (isPlayingRef.current) {
      handlePause()
    } else {
      handlePlay()
    }
  }

  //monitor for spacebar press to toggle play/pause
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.code === 'Space') {
        event.preventDefault()
        togglePlayPause()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isPlayingRef.current])

  async function handleAudioOfVideoAdd (file) {
    if (audioBuffersOfFilesRef.current.has(file)) return
    //call frameTools helpers to extract audio packets
    let chunks = await getAudioPacketsOfFileForCaching(file)
    audioBuffersOfFilesRef.current.set(file, chunks)
  }

  function handleAudioClipClick(event) {
    if (didDragClipRef.current) {
      didDragClipRef.current = false
      return
    }
    const audioClip = event.target.closest('.audioClip')
    if (!audioClip) return
    const clickedClipIndex = Number(audioClip.dataset.clipIndex)
    if (selectedClipRef.current !== null) {
      videoClipRefs.current[selectedClipRef.current].querySelector('.clipSelectionBorder').style.display = 'none'
      selectedClipRef.current = null
    }
    if (selectedAudioClipRef.current === clickedClipIndex) {
      //deselect clip
      selectedAudioClipRef.current = null
      audioClip.querySelector('.clipSelectionBorder').style.display = 'none'
    } else {
      //deselect previous clip if any
      if (selectedAudioClipRef.current !== null) {
        let previousClipIndex = selectedAudioClipRef.current
        audioClipRefs.current[previousClipIndex].querySelector('.clipSelectionBorder').style.display = 'none'
      }
      //select new clip
      selectedAudioClipRef.current = clickedClipIndex
      audioClipRefs.current[clickedClipIndex].querySelector('.clipSelectionBorder').style.display = 'block'
    }
  }

  function handleAudioClipDrag(event) {
    const target = event.target
    if (target.closest('.audioClipHandle')) return handleAudioClipTrim(event)
    const clip = target.closest('.audioClip')
    if (!clip) return
    const index = Number(clip.dataset.clipIndex)
    didDragClipRef.current = false
    isDraggingAudioClipRef.current = true
    audioClipInteractionRef.current = { index, x: event.clientX + getTimelineScrollLeft(), y: event.clientY, trackIndex: audioClipsRef.current[index].trackIndex }
  }

  function handleAudioClipTrim(event) {
    const handle = event.target.closest('.audioClipHandle')
    if (!handle) return
    isDraggingAudioClipRef.current = false
    didDragClipRef.current = true
    audioClipInteractionRef.current = { index: Number(handle.closest('.audioClip').dataset.clipIndex), side: handle.dataset.handle }
  }

  async function handleAudioClipDrop(event) {
    const track = event.target.closest('.audioTrack')
    if (!track) return
    event.preventDefault()
    const index = event.dataTransfer.getData('text/plain')
    const file = filesRef.current[index]
    const details = fileDetails[index]
    if (!file || !details) return
    await handleAudioOfVideoAdd(file)
    if (!audioBuffersOfFilesRef.current.get(file)?.length) return
    const container = track.closest('.innerTracksContainer')
    const start = Math.max(0, (event.clientX - container.getBoundingClientRect().left + container.scrollLeft) / pixelsPerSecond)
    const end = start + details.duration
    let trackIndex = Number(track.dataset.trackIndex)
    // check if the new clip overlaps with any existing clips on the same track
    const overlappingClip = audioClipsRef.current.find(clip => clip.trackIndex === trackIndex && !(end <= clip.startTimeOnTimeline || start >= clip.endTimeOnTimeline))
    console.error('ran')
    if (overlappingClip) {
      console.log('New audio clip overlaps with existing clip on track', trackIndex, 'Finding next available track index...')
      // if it does, find the next available track index that doesn't overlap
      let nextTrackIndex = trackIndex + 1
      while (audioClipsRef.current.some(clip => clip.trackIndex === nextTrackIndex && !(end <= clip.startTimeOnTimeline || start >= clip.endTimeOnTimeline))) {
        nextTrackIndex++
      }
      trackIndex = nextTrackIndex
      // if the next available track index is greater than the current audioTrackCount, update the audioTrackCount
      if (trackIndex >= audioTrackCount.current) {
        audioTrackCount.current = trackIndex + 1
        setAudioTrackCountState(audioTrackCount.current)
      }
    }
    setAudioClips(clips => [...clips, { title: file.name, duration: details.duration, sourceDuration: details.duration, startTimeOnTimeline: start, endTimeOnTimeline: end, insideClipStartTime: 0, insideClipEndTime: details.duration, file, trackIndex, type: 'audio' }])
    setDuration(value => Math.max(value, end))
  }

  useEffect(() => {
    const handleMouseMove = (event) => {
      const action = audioClipInteractionRef.current
      if (!action) return
      const index = action.index
      if (isDraggingAudioClipRef.current) {
        const x = event.clientX + getTimelineScrollLeft()
        const delta = (x - action.x) / pixelsPerSecond
        const trackIndex = Math.max(0, action.trackIndex + Math.round((event.clientY - action.y) / (window.innerHeight * 0.07)))
        if (delta || trackIndex !== audioClipsRef.current[index].trackIndex) {
          if (!didDragClipRef.current) {
            if (selectedClipRef.current !== null) {
              videoClipRefs.current[selectedClipRef.current].querySelector('.clipSelectionBorder').style.display = 'none'
              selectedClipRef.current = null
            }
            if (selectedAudioClipRef.current !== null) audioClipRefs.current[selectedAudioClipRef.current].querySelector('.clipSelectionBorder').style.display = 'none'
            selectedAudioClipRef.current = index
            audioClipRefs.current[index].querySelector('.clipSelectionBorder').style.display = 'block'
          }
          didDragClipRef.current = true
          if (trackIndex >= audioTrackCount.current) {
            audioTrackCount.current = trackIndex + 1
            setAudioTrackCountState(audioTrackCount.current)
          }
          setAudioClips(clips => clips.map((clip, i) => {
            if (i !== index) return clip
            const startTimeOnTimeline = Math.max(0, clip.startTimeOnTimeline + delta)
            return { ...clip, startTimeOnTimeline, endTimeOnTimeline: startTimeOnTimeline + clip.duration, trackIndex }
          }))
        }
        action.x = x
        return
      }
      // Convert the cursor's screen position to a frame-aligned timeline time.
      const timeline = document.querySelector('.innerTracksContainer')
      if (!timeline) return
      const targetTime = timeSyncedWithFrameRate((event.clientX - timeline.getBoundingClientRect().left + getTimelineScrollLeft()) / pixelsPerSecond)
      const clip = audioClipsRef.current[index]
      const edgeTime = action.side === 'left' ? clip.startTimeOnTimeline : clip.endTimeOnTimeline
      const delta = targetTime - edgeTime
      if (!delta) return
      setAudioClips(clips => clips.map((clip, i) => {
        if (i !== index) return clip
        let start = clip.startTimeOnTimeline, end = clip.endTimeOnTimeline
        let insideStart = clip.insideClipStartTime, insideEnd = clip.insideClipEndTime
        const min = 1 / projectFrameRateRef.current
        if (action.side === 'left') {
          let change = Math.min(clip.duration - min, Math.max(-Math.min(start, insideStart), delta))
          const previousEnd = Math.max(0, ...clips.filter((other, j) => j !== i && other.trackIndex === clip.trackIndex && other.endTimeOnTimeline <= start).map(other => other.endTimeOnTimeline))
          change = Math.max(change, previousEnd - start)
          start += change
          insideStart += change

          // check if the new start time is close to any other clip's end time on any track and snap to it if within a threshold
          const snapThreshold = 3 / pixelsPerSecond
          const snapDistance = snapThreshold
          let snapPosition = null
          clips.forEach((other, j) => {
            if (j === i) return
            const edges = other.trackIndex === clip.trackIndex ? [other.endTimeOnTimeline] : [other.startTimeOnTimeline, other.endTimeOnTimeline]
            edges.forEach(edge => {
              const distance = Math.abs(edge - start)
              if (edge >= previousEnd && edge <= clip.endTimeOnTimeline - min && distance <= snapDistance) {
                snapPosition = edge
              }
            })
          })
          if (snapPosition !== null) {
            start = snapPosition
            insideStart = clip.insideClipStartTime + start - clip.startTimeOnTimeline
          }
        } else {
          const nextStart = Math.min(Infinity, ...clips.filter((other, j) => j !== i && other.trackIndex === clip.trackIndex && other.startTimeOnTimeline >= end).map(other => other.startTimeOnTimeline))
          const change = Math.max(min - clip.duration, Math.min((clip.sourceDuration || insideEnd) - insideEnd, nextStart - end, delta))
          end += change
          insideEnd += change
          // check if the new end time is close to any other clip's start time on any track and snap to it if within a threshold
          const snapThreshold = 3 / pixelsPerSecond
          const snapDistance = snapThreshold
          let snapPosition = null
          clips.forEach((other, j) => {
            if (j === i) return
            const edges = other.trackIndex === clip.trackIndex ? [other.startTimeOnTimeline] : [other.startTimeOnTimeline, other.endTimeOnTimeline]
            edges.forEach(edge => {
              const distance = Math.abs(edge - end)
              if (edge >= clip.startTimeOnTimeline + min && edge <= clip.endTimeOnTimeline + ((clip.sourceDuration || insideEnd) - insideEnd) && distance <= snapDistance) {
                snapPosition = edge
              }
            })
          })
          if (snapPosition !== null) {
            end = snapPosition
            insideEnd = clip.insideClipEndTime + end - clip.endTimeOnTimeline
          }
        }
        return { ...clip, startTimeOnTimeline: start, endTimeOnTimeline: end, duration: end - start, insideClipStartTime: insideStart, insideClipEndTime: insideEnd }
      }))
    }
    const handleMouseUp = () => {
      const action = audioClipInteractionRef.current
      if (isDraggingAudioClipRef.current && action && didDragClipRef.current) {
        const clip = audioClipsRef.current[action.index]
        let trackIndex = clip.trackIndex
        while (audioClipsRef.current.some((other, i) => i !== action.index && other.trackIndex === trackIndex && clip.startTimeOnTimeline < other.endTimeOnTimeline && clip.endTimeOnTimeline > other.startTimeOnTimeline)) trackIndex++
        if (trackIndex >= audioTrackCount.current) {
          audioTrackCount.current = trackIndex + 1
          setAudioTrackCountState(audioTrackCount.current)
        }
        setAudioClips(clips => clips.map((item, i) => i === action.index ? { ...item, trackIndex } : item))
      }
      isDraggingAudioClipRef.current = false
      audioClipInteractionRef.current = null
    }
    const handleDragOver = (event) => {
      if (event.target.closest('.audioTrack')) {
        event.preventDefault()
      }
    }

    document.addEventListener('click', handleAudioClipClick)
    document.addEventListener('mousedown', handleAudioClipDrag)
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
    document.addEventListener('dragover', handleDragOver)
    document.addEventListener('drop', handleAudioClipDrop)

    return () => {
      document.removeEventListener('click', handleAudioClipClick)
      document.removeEventListener('mousedown', handleAudioClipDrag)
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      document.removeEventListener('dragover', handleDragOver)
      document.removeEventListener('drop', handleAudioClipDrop)
    }
  }, [fileDetails, pixelsPerSecond])

  return (
    <div className='masterContainer'>
      <div className='topBar'>
        <button onClick={handleExport}>Export</button>
      </div>
      {page === "test" &&
      <div className='testContainer'>
        <p>This page is just for my stupid tests, nothing to see here.</p>
        <p>Upload a file</p>
        <input type="file" name="file" id="file" onChange={handleTestFileChange} />
        <input type="text" name="timestamp" id="timestamp" placeholder='Timestamp of frame to display' onChange={handleTestFrameChange} />
        <button onClick={handleTestButtonClick}>Display frame</button>
        <canvas ref={canvasRef} id="canvas" width="60vw" height="40vh"></canvas>
      </div>
      }
      {page === "edit" &&
      <div className='editContainer'>
        <div className='editFileViewer'>
          <p>File Viewer</p>
          <p>Upload a file</p>
          <input type="file" name="file" id="file" accept="video/*" onChange={handleEditFileInput} />
          <div className='fileList'>
            {filesRef.current.map((file, index) => (
              <div key={index} className='fileItem' draggable={true} onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', index);
              }}>
                <canvas ref={(el) => (fileCanvasRefs.current[index] = el)} id={`fileCanvas-${index}`} key={index + "canvas"}  ></canvas>
                <p>{file.name}</p>
              </div>
            ))}
          </div>

        </div>
        <div className='editFrameViewer'>
          <p>Preview</p>
          <canvas ref={editCanvasRef} id="editCanvas" width="60vw" height="40vh"></canvas>
        </div>
        <div className='editPropertiesPanel'>
          <p>Properties</p>
          <p>To be added</p>
        </div>
        <div className='editTimeline'>
          <div className='timelineTools'>
            <button onClick={handlePlay}>Play</button>
            <button onClick={handlePause}>Pause</button>
            <button onClick={() => { videoTrackCount.current += 1; setVideoTrackCountState(videoTrackCount.current) }}>+ Video Track</button>
            <button onClick={() => { audioTrackCount.current += 1; setAudioTrackCountState(audioTrackCount.current) }}>+ Audio Track</button>
            <button onClick={handleCutVideoClip}>Cut</button>
          </div>
          <div className='timelineContainer' draggable={false}>
            <div className='timelineTimeContainer' draggable={false} style={{ gridRow: '1', gridColumn: '1 / -1', width: 'calc(100% - 1dvw)', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', paddingRight: '1dvw', fontSize: '1.5dvh' }}>
            <p style={{ margin: '5px' }}> {Math.trunc(currentTimeState)}s:{(currentTimeState * projectFrameRateRef.current).toFixed(0) % projectFrameRateRef.current}f</p>
          </div>
          <div className='timelineSecondsBar' draggable={false} style={{ gridRow: '2', gridColumn: '2', overflow: 'hidden' }} onMouseDown={handleTimelineClick}>
            <div className='timelineSecondsContent' draggable={false} style={{ position: 'relative', left: -timelineScrollLeft, width: duration * pixelsPerSecond, height: '100%' }}>
              {Array.from({ length: Math.ceil(duration) }, (_, i) => (
                <div key={i} className='timelineSecond' draggable={false} style={{ position: 'absolute', left: `${i * pixelsPerSecond}px`, WebkitUserSelect: 'none', MozUserSelect: 'none', msUserSelect: 'none', userSelect: 'none' }}>
                  {i}
                </div>
              ))}
            </div>
          </div>
          <div className='timelineCurrentTimeBarContainer' style={{ position: 'fixed', minHeight: '80%', minWidth: '100%', pointerEvents: 'none', zIndex: '1100' }}>
              <div className='theTopOfTheHandleThingy' onMouseDown={timelineBarClickStart} onMouseUp={timelineBarClickEnd} style={{ position: 'absolute', bottom: 'calc(100% - 4vh)', left: `calc(10vw + ${currentTimeState * pixelsPerSecond - timelineScrollLeft}px - 6px)`, height: '1vh', width: '18px', backgroundColor: 'var(--timeline-bar-color-gray2)', zIndex: '1101', pointerEvents: 'auto' }}></div>
              <div className='timelineCurrentTime' onMouseDown={timelineBarClickStart} onMouseUp={timelineBarClickEnd} style={{ left: `calc(10vw + ${currentTimeState * pixelsPerSecond - timelineScrollLeft}px)`, height: '35vh', width: '6px', backgroundColor: 'var(--timeline-bar-color-gray)', position: 'absolute', top: '3.5vh', pointerEvents: 'auto', zIndex: '1100' }}></div> 
          </div>
          <div className='tracksContainer' style={{ gridRow: '3', gridColumn: '1 / -1', display: 'flex', flexDirection: 'row', justifyContent: 'flex-start', height: '95%', width: '100%', maxHeight: '40vh', overflowX: 'hidden', overflowY: 'auto' }}>
            <div className='trackNamesContainer' style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', height: 'max-content', minHeight: '100%', width: '10vw', borderRight: '1px solid var(--border-dark-2)' }}>
              {Array.from({ length: videoTrackCountState }, (_, index) => videoTrackCount.current - index - 1).map((trackIndex) => (
                <div key={trackIndex} className='videoTrackName' style={{ minHeight: '7vh', display: 'flex', justifyContent: 'flex-start', alignItems: 'center', width: '10vh', borderBottom: '1px solid var(--border-dark-2)' }}>
                  <p style={{ WebkitUserSelect: 'none', MozUserSelect: 'none', msUserSelect: 'none', userSelect: 'none' }}>Video Track {trackIndex + 1}</p>
                </div>
              ))}
              {Array.from({ length: audioTrackCountState }, (_, index) => (
                <div key={index} className='audioTrackName' style={{ minHeight: '7vh', display: 'flex', justifyContent: 'flex-start', alignItems: 'center', width: '10vh', borderBottom: '1px solid var(--border-dark-2)' }}>
                  <p style={{ WebkitUserSelect: 'none', MozUserSelect: 'none', msUserSelect: 'none', userSelect: 'none' }}>Audio Track {index + 1}</p>
                </div>
              ))}
            </div>
            <div className='innerTracksContainer' onScroll={(event) => { setTimelineScrollLeft(event.currentTarget.scrollLeft); if (timelineScrollbarRef.current) timelineScrollbarRef.current.scrollLeft = event.currentTarget.scrollLeft }} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', height: 'max-content', minHeight: '100%', width: '90vw', overflowX: 'auto', overflowY: 'visible', position: 'relative', scrollbarWidth: 'none' }}>
              <div className='videoTracksContainer'  style={{ minWidth: Math.max(window.innerWidth * 0.9, duration * pixelsPerSecond) }}>
                
                {Array.from({ length: videoTrackCountState }, (_, index) => videoTrackCountState - index - 1).map((trackIndex) => (
                  <div key={trackIndex} className='videoTrack' onDrop={handleVideoDrop} onDragOver={(e) => e.preventDefault()} style={{ height: '7vh', minWidth: '100%', position: 'relative' }}>
                    {videoClips.filter((clip) => clip.trackIndex === trackIndex).map((clip, clipIndex) => (
                      <div className='videoClipWrapper' ref={(el) => videoClipRefs.current[videoClips.indexOf(clip)] = el} key={clipIndex} data-clip-index={videoClips.indexOf(clip)} onClick={(e) => handleClipClick(e, clip)} style={{ position: 'absolute', left: clip.startTimeOnTimeline * pixelsPerSecond, height: '100%', width: clip.duration * pixelsPerSecond, display: 'flex', justifyContent: 'center' }} >
                        
                        <div key={clipIndex} className='videoClip' style={{ flex: 1, backgroundColor: 'red', position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100%', minWidth: '100%' }}>
                          <div className='clipHandle leftHandle' data-clip-index={videoClips.indexOf(clip)} data-handle='left' style={{ position: 'absolute', left: 0, top: 0, width: '6px', height: '100%', backgroundColor: 'var(--timeline-bar-color-gray)', cursor: 'ew-resize' }}></div>
                          {clipCanvasHandler(clip, clipIndex)}
                          <div className='clipHandle rightHandle' data-clip-index={videoClips.indexOf(clip)} data-handle='right' style={{ position: 'absolute', right: 0, top: 0, width: '6px', height: '100%', backgroundColor: 'var(--timeline-bar-color-gray)', cursor: 'ew-resize' }}></div>
                          <div className='clipSelectionBorder' style={{ position: 'absolute', inset: 0, border: '2px solid pink', boxSizing: 'border-box', pointerEvents: 'none', display: 'none', zIndex: 1 }}></div>
                          {clip.expandableLeft && (
                            <div className='canExpandLeftEffect' style={{ position: 'absolute', left: 6, top: 0, width: '1vw', height: '100%', pointerEvents: 'none', zIndex: 1 }}></div>
                          )}
                          {clip.expandableRight && (
                            <div className='canExpandRightEffect' style={{ position: 'absolute', right: 6, top: 0, width: '1vw', height: '100%', pointerEvents: 'none', zIndex: 1 }}></div>
                          )}
                        </div>
                        
                      </div>
                    ))}
                    <div className='trackDivider' style={{ height: '1px', minWidth: '100%', backgroundColor: 'var(--border-dark-2)' }}></div>
                  </div>
                  
                ))}
              </div>
              <div className='audioTracksContainer' style={{ minWidth: Math.max(window.innerWidth * 0.9, duration * pixelsPerSecond) }}>
                
                {Array.from({ length: audioTrackCountState }, (_, index) => (
                  <div key={index} className='audioTrack' data-track-index={index} style={{ minHeight: '7vh', minWidth: '100%', position: 'relative' }}>
                    <div className='trackDivider' style={{ height: '1px', minWidth: '100%', backgroundColor: 'var(--border-dark-2)' }}></div>
                    {audioClips.filter((clip) => clip.trackIndex === index).map((clip, clipIndex) => (
                      <div key={clipIndex} ref={(el) => audioClipRefs.current[audioClips.indexOf(clip)] = el} className='audioClip' data-clip-index={audioClips.indexOf(clip)} style={{ position: 'absolute', left: clip.startTimeOnTimeline * pixelsPerSecond, width: clip.duration * pixelsPerSecond, height: '100%', backgroundColor: 'var(--highlight-light-blue)', overflow: 'hidden' }}>
                        <div className='clipHandle audioClipHandle leftHandle' data-handle='left' style={{ position: 'absolute', left: 0, top: 0, width: '6px', height: '100%', backgroundColor: 'var(--timeline-bar-color-gray)', cursor: 'ew-resize', zIndex: 2 }}></div>
                        {audioCanvasHandler(clip, clipIndex)}
                        <div className='clipHandle audioClipHandle rightHandle' data-handle='right' style={{ position: 'absolute', right: 0, top: 0, width: '6px', height: '100%', backgroundColor: 'var(--timeline-bar-color-gray)', cursor: 'ew-resize', zIndex: 2 }}></div>
                        <div className='clipSelectionBorder' style={{ position: 'absolute', inset: 0, border: '2px solid pink', boxSizing: 'border-box', pointerEvents: 'none', display: 'none', zIndex: 100 }}></div>
                      </div>
                    ))}
                    
                  </div>
                ))}
                <div className='trackDivider' style={{ height: '1px', minWidth: '100%', width: 'auto', backgroundColor: 'red' }}></div>
              </div>
            </div>
          </div>
            <div className='timelineHorizontalScrollbar' ref={timelineScrollbarRef} onScroll={(event) => { const timeline = document.querySelector('.innerTracksContainer'); if (timeline) timeline.scrollLeft = event.currentTarget.scrollLeft }} style={{ position: 'fixed', left: '10vw', bottom: '5dvh', width: '90vw', height: '16px', overflowX: 'auto', overflowY: 'hidden', zIndex: 1200, background: 'var(--bg-dark-1)' }}><div style={{ width: Math.max(window.innerWidth * 0.9, duration * pixelsPerSecond), height: '1px' }}></div></div>
          </div>
        </div>
      </div>
      }
      <div className='navContainer'>
        <button onClick={() => setPage("test")}>Test</button>
        <button onClick={() => setPage("edit")}>Edit</button>
      </div>
      <div className='renderCanvasContainer'>
        <canvas ref={exportCanvasRef} style={{ position: 'fixed', top: 0, left: '200vw' }} id="exportCanvas" width={projectWidthRef.current} height={projectHeightRef.current}></canvas>
      </div>

    </div>
  
  )
}

export default App
