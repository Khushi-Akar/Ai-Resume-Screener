from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks, Request
from limiter import limiter
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm

from sqlalchemy.orm import Session
from jose import jwt, JWTError
from passlib.context import CryptContext
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
from dotenv import load_dotenv

_backend_env = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_backend_env if _backend_env.exists() else None)

from models.database import get_db, User
from models.schemas import UserCreate, UserResponse, Token
from services.email_service import send_welcome_email

router = APIRouter(prefix="/api/auth", tags=["auth"])

# =========================
# SECURITY SETUP
# =========================

pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 240))

# 🔥 Safety check (IMPORTANT)
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY not found in environment variables")


# =========================
# PASSWORD FUNCTIONS
# =========================

def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


# =========================
# JWT CREATION
# =========================

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=EXPIRE_MINUTES)
    to_encode.update({"exp": expire})

    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


# =========================
# TOKEN VERIFICATION (IMPORTANT)
# =========================

def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("user_id")
        email = payload.get("sub")

        if user_id is None:
            raise HTTPException(
                status_code=401,
                detail="Invalid token"
            )

    except JWTError:
        raise HTTPException(
            status_code=401,
            detail="Could not validate credentials"
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user


# =========================
# REGISTER
# =========================

@router.post("/register", response_model=UserResponse)
@limiter.limit("5/minute")
async def register(
    request: Request,
    user_data: UserCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    password = user_data.password or ""
    if len(password) < 8 or not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters and include a letter and a number"
        )

    email = user_data.email.strip().lower() if user_data.email else ""
    existing = db.query(User).filter(User.email == email).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    user = User(
        email=email,
        hashed_password=hash_password(user_data.password)
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    # Queue welcome email
    background_tasks.add_task(send_welcome_email, email)

    return user


# =========================
# LOGIN
# =========================

@router.post("/login", response_model=Token)
@limiter.limit("10/minute")
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):

    username = form_data.username.strip().lower() if form_data.username else ""
    user = db.query(User).filter(User.email == username).first()

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password"
        )

    token = create_access_token(
        {
            "sub": user.email,
            "user_id": user.id,
            "is_admin": user.is_admin
        }
    )

    return {
        "access_token": token,
        "token_type": "bearer"
    }


@router.get("/me", response_model=UserResponse)
def get_me(current_user=Depends(get_current_user)):
    return current_user


@router.post("/preferences")
def update_preferences(
    enabled: bool,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    current_user.email_notifications_enabled = enabled
    db.commit()
    return {
        "status": "success",
        "email_notifications_enabled": current_user.email_notifications_enabled
    }