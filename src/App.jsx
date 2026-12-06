import { useState, useRef } from 'react'
import './App.css'
import { drawFrameOnCanvas, setCanvasSize } from './components/FrameTools.js'

function App() {
  const [file, setFile] = useState(null)
  const [frame, setFrame] = useState(0)
  const canvasRef = useRef(null)
  function handleFileChange(event) {
    let file = event.target.files[0]
    if (file) {
      console.log('Selected file:', file.name)
      setFile(file)
    }
  }

  function handleButtonClick() {
    if (file && canvasRef.current) {
      let ctx = canvasRef.current.getContext('2d')
      setCanvasSize(ctx, 640, 480)
      drawFrameOnCanvas(file, frame, ctx, 640)
    }
  }

  function handleFrameChange(event) {
    let frame = parseFloat(event.target.value)
    if (!isNaN(frame)) {
      setFrame(frame)
    }
  }

  return (
    <div className='editorContainer'>
        <p>Uuuh does this work</p>
        <p>Upload a file</p>
        <input type="file" name="file" id="file" onChange={handleFileChange} />
        <input type="text" name="timestamp" id="timestamp" placeholder='Timestamp of frame to display' onChange={handleFrameChange} />
        <button onClick={handleButtonClick}>Display frame</button>
        <canvas ref={canvasRef} id="canvas" width="60vw" height="40vh"></canvas>
    </div>
  )
}

export default App
