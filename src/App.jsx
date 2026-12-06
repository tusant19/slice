import { useState, useRef } from 'react'
import './App.css'
import { drawFrameOnCanvas, setCanvasSize, getFileDetails } from './components/FrameTools.js'

function App() {
  const [testFile, setTestFile] = useState(null)
  const [testFrame, setTestFrame] = useState(0)
  const [page, setPage] = useState("edit")
  const canvasRef = useRef(null)
  const editCanvasRef = useRef(null)
  const [files, setFiles] = useState([])
  const [fileDetails, setFileDetails] = useState([])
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
      drawFrameOnCanvas(testFile, testFrame, ctx, 640)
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
      console.log('Selected file:', file.name)
      for (let i = 0; i < files.length; i++) {
        if (files[i].name === file.name) {
          console.log('File already exists in the list.')
          return
        }
      }
      let fileDetails = getFileDetails(file)
      setFiles(prevFiles => [...prevFiles, file])
      setFileDetails(prevDetails => [...prevDetails, fileDetails])
    }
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
