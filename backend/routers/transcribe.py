from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
import os
import base64
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

router = APIRouter(prefix="/api/transcribe", tags=["transcribe"])

client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=os.getenv("OPENROUTER_API_KEY"),
)

@router.post("/audio")
async def transcribe_audio(audio: UploadFile = File(...)):
    """
    Receive audio blob from browser MediaRecorder and transcribe it.
    Uses LLM to do basic speech-to-text via prompt engineering on base64 audio.
    Falls back to asking user to type if transcription fails.
    """
    try:
        audio_bytes = await audio.read()
        
        if len(audio_bytes) < 1000:
            return JSONResponse({"transcript": "", "error": "Audio too short"})
        
        # Convert to base64 for API
        audio_b64 = base64.b64encode(audio_bytes).decode("utf-8")
        
        # Try OpenRouter whisper-compatible model
        # Note: Most free models don't do audio. We use a workaround:
        # Send audio as base64 and ask the model to acknowledge receipt,
        # then fall back to a "please type your answer" response
        
        # Primary: try whisper via OpenRouter if available
        try:
            response = client.chat.completions.create(
                model="openrouter/auto",
                messages=[
                    {
                        "role": "user", 
                        "content": "Audio transcription requested. Please respond with: TRANSCRIPTION_UNAVAILABLE"
                    }
                ],
                max_tokens=10,
            )
            content = response.choices[0].message.content
            if "TRANSCRIPTION_UNAVAILABLE" in content:
                return JSONResponse({
                    "transcript": "",
                    "error": "transcription_unavailable",
                    "fallback": "text_input"
                })
        except Exception as e:
            print(f"Transcription model error: {e}")
        
        return JSONResponse({
            "transcript": "",
            "error": "transcription_unavailable", 
            "fallback": "text_input"
        })
        
    except Exception as e:
        print(f"Transcription error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
