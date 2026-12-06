import { useState, useRef } from 'react'
import './App.css'
import { drawFrameOnCanvas, setCanvasSize, getFileDetails } from './components/FrameTools.js'

function App() {
  const [testFile, setTestFile] = useState(null)
  const [testFrame, setTestFrame] = useState(0)
  const [page, setPage] = useState("edit")
  const canvasRef = useRef(null)
  const editCanvasRef = useRef(null)
  const filesRef = useRef([])
  const [fileDetails, setFileDetails] = useState([])
  const fileCanvasRefs = useRef([])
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

  function handleTestFrameChange(event) {
    let frame = parseFloat(event.target.value)
    if (!isNaN(frame)) {
      setTestFrame(frame)
    }
  }

  function handleEditFileInput(event) {
    
    let file = event.target.files[0]
    
    if (file) {
      filesRef.current.push(file)
      let fileDetails = getFileDetails(file, null)
      
      setFileDetails(prevDetails => [...prevDetails, fileDetails])
      console.log('File details:', fileDetails)
    }
  }

  function updateThumbnail() {
    console.log('Updating thumbnails for files:', filesRef.current)
    filesRef.current.forEach((file, index) => {
      console.log(`Updating thumbnail for file: ${file.name} at index ${index}`)
      let canvas = fileCanvasRefs.current[index]
      if (canvas) {
        let ctx = canvas.getContext('2d')
        drawFrameOnCanvas(file, 0, ctx)
      }
    })
  }

  return (
    <div className='masterContainer'>
      {page === "test" &&
      <div className='testContainer'>
        <p>Uuuh does this work</p>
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
          <input type="file" name="file" id="file" onChange={handleEditFileInput} />
          <div className='fileList'>
            {filesRef.current.map((file, index) => (
              <div key={index} className='fileItem' onLoad={updateThumbnail} ref={(el) => {
                updateThumbnail()
              }}>
                <canvas ref={(el) => (fileCanvasRefs.current[index] = el)} id={`fileCanvas-${index}`} key={index + "canvas"} width="160" height="90" ></canvas>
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
          <p>Timeline</p>
          <p>To be added</p>
        </div>
      </div>
      }
      <div className='navContainer'>
        <button onClick={() => setPage("test")}>Test</button>
        <button onClick={() => setPage("edit")}>Edit</button>
      </div>
    </div>
  
  )
}

export default App
