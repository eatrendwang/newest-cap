from fastapi import APIRouter, HTTPException, Depends, Header
from app.models.schemas import (
    SendCodeRequest, UserRegisterRequest, UserResponse, UserLoginRequest,
    ResetPasswordRequest, UserProfileResponse, UpdateProfileRequest
)
import jwt
from app.repositories.user_repo import (
    getuserbyemail, getuserbyusername, createuser, saveverifycode, getverifycode,
    getuserbyid, updateuserpassword, updateuserprofile
)
from app.config import settings
import smtplib
from email.mime.text import MIMEText
import random
import uuid
import time
import base64
from datetime import datetime, timedelta
from passlib.context import CryptContext

router = APIRouter(prefix="/auth", tags=["auth"])
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

captcha_store = {}

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def send_smtp_email(receiver_email: str, code: str, subject: str = "Website Verification Code"):
    email_message = MIMEText(f"Your verification code is: {code}. It is valid for 5 minutes.")
    email_message["Subject"] = subject
    email_message["From"] = settings.smtpemail
    email_message["To"] = receiver_email

    with smtplib.SMTP_SSL(settings.smtpserver, settings.smtpport) as smtp_server:
        smtp_server.login(settings.smtpemail, settings.smtppassword)
        smtp_server.sendmail(settings.smtpemail, [receiver_email], email_message.as_string())

# --- JWT dependency ---
def get_current_user(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")
    
    token = authorization.split(" ")[1]
    try:
        payload = jwt.decode(token, settings.secretkey, algorithms=[settings.algorithm])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token payload")
        
        # hardcoded test accounts
        if user_id == "hardcoded_admin_id":
            return {
                "id": "hardcoded_admin_id",
                "username": "admin",
                "email": "admin@example.com",
                "createdat": "2026-01-01 00:00:00",
                "preferred_style": "auto",
                "gender": None,
                "birthday": None
            }
        if user_id == "hardcoded_user_id":
            return {
                "id": "hardcoded_user_id",
                "username": "user",
                "email": "user@example.com",
                "createdat": "2026-01-01 00:00:00",
                "preferred_style": "auto",
                "gender": None,
                "birthday": None
            }
            
        user_record = getuserbyid(user_id)
        if not user_record:
            raise HTTPException(status_code=401, detail="User not found")
        return user_record
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Could not validate credentials")

@router.get("/captcha")
def get_captcha():
    num1 = random.randint(1, 9)
    num2 = random.randint(1, 9)
    operator = random.choice(["+", "-"])
    
    if operator == "-" and num1 < num2:
        num1, num2 = num2, num1
        
    question = f"{num1} {operator} {num2} = ?"
    answer = str(num1 + num2 if operator == "+" else num1 - num2)
    
    captcha_id = str(uuid.uuid4())
    captcha_store[captcha_id] = {
        "answer": answer,
        "expires_at": time.time() + 60
    }
    
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="130" height="40" viewBox="0 0 130 40">
        <rect width="100%" height="100%" fill="#f4f4f9" rx="4"/>
        <text x="65" y="28" font-size="22" font-weight="bold" text-anchor="middle" font-family="monospace" fill="#333" letter-spacing="2">{question}</text>
        <line x1="{random.randint(0,20)}" y1="{random.randint(0,40)}" x2="{random.randint(110,130)}" y2="{random.randint(0,40)}" stroke="#888" stroke-width="2"/>
        <line x1="{random.randint(0,20)}" y1="{random.randint(0,40)}" x2="{random.randint(110,130)}" y2="{random.randint(0,40)}" stroke="#aaa" stroke-width="1.5"/>
    </svg>"""
    
    b64_svg = base64.b64encode(svg.encode('utf-8')).decode('utf-8')
    image_base64 = f"data:image/svg+xml;base64,{b64_svg}"
    
    return {"captchaid": captcha_id, "captchaimage": image_base64}

@router.post("/sendcode")
def send_code(request_data: SendCodeRequest):
    existing_user = getuserbyemail(request_data.email)
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    verify_code = str(random.randint(100000, 999999))
    expires_at = (datetime.now() + timedelta(minutes=5)).strftime("%Y-%m-%d %H:%M:%S")
    
    saveverifycode(request_data.email, verify_code, expires_at)
    
    try:
        send_smtp_email(request_data.email, verify_code, subject="Website Registration Verification Code")
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to send email. Please check email configuration.")
        
    return {"message": "Verification code sent successfully"}

@router.post("/forgot-sendcode")
def send_forgot_code(request_data: SendCodeRequest):
    existing_user = getuserbyemail(request_data.email)
    if not existing_user:
        raise HTTPException(status_code=404, detail="Email address is not registered")

    verify_code = str(random.randint(100000, 999999))
    expires_at = (datetime.now() + timedelta(minutes=5)).strftime("%Y-%m-%d %H:%M:%S")
    
    saveverifycode(request_data.email, verify_code, expires_at)
    
    try:
        send_smtp_email(request_data.email, verify_code, subject="Password Reset Verification Code")
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to send email. Please check email configuration.")
        
    return {"message": "Password reset verification code sent"}

@router.post("/reset-password")
def reset_password(request_data: ResetPasswordRequest):
    if len(request_data.newpassword) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long")

    verify_record = getverifycode(request_data.email)
    if not verify_record:
        raise HTTPException(status_code=400, detail="Please request a verification code first")
        
    current_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    if current_time > verify_record["expiresat"]:
        raise HTTPException(status_code=400, detail="Verification code expired, please request a new one")
        
    if verify_record["code"] != request_data.verifycode:
        raise HTTPException(status_code=400, detail="Invalid verification code")
        
    hashed_password = get_password_hash(request_data.newpassword)
    updateuserpassword(request_data.email, hashed_password)
    
    return {"message": "Password reset successfully. You can now login with your new password."}

@router.post("/register", response_model=UserResponse)
def register_user(request_data: UserRegisterRequest):
    if len(request_data.username.strip()) < 5:
        raise HTTPException(status_code=400, detail="Username must be at least 5 characters long")
    if len(request_data.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long")

    existing_username = getuserbyusername(request_data.username)
    if existing_username:
        raise HTTPException(status_code=400, detail="Username already taken")
        
    existing_email = getuserbyemail(request_data.email)
    if existing_email:
        raise HTTPException(status_code=400, detail="Email already registered")
        
    verify_record = getverifycode(request_data.email)
    if not verify_record:
        raise HTTPException(status_code=400, detail="Please get a verification code first")
        
    current_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    if current_time > verify_record["expiresat"]:
        raise HTTPException(status_code=400, detail="Verification code expired, please request a new one")
        
    if verify_record["code"] != request_data.verifycode:
        raise HTTPException(status_code=400, detail="Invalid verification code")
        
    user_id = str(uuid.uuid4())
    hashed_password = get_password_hash(request_data.password)
    
    createuser(user_id, request_data.username, request_data.email, hashed_password)
    
    return UserResponse(
        id=user_id,
        username=request_data.username,
        email=request_data.email,
        createdat=current_time,
        preferred_style="auto",
        gender=None,
        birthday=None
    )

def create_access_token(data: dict):
    to_encode = data.copy()
    expire_time = datetime.now() + timedelta(minutes=settings.accesstokenexpireminutes)
    to_encode.update({"exp": expire_time})
    encoded_jwt = jwt.encode(to_encode, settings.secretkey, algorithm=settings.algorithm)
    return encoded_jwt

@router.post("/login")
def login_user(request_data: UserLoginRequest):
    captcha_record = captcha_store.get(request_data.captchaid)
    if not captcha_record:
        raise HTTPException(status_code=400, detail="CAPTCHA expired or invalid, please click the image to refresh")
        
    if time.time() > captcha_record["expires_at"]:
        del captcha_store[request_data.captchaid]
        raise HTTPException(status_code=400, detail="CAPTCHA expired, please click the image to refresh")
        
    if captcha_record["answer"] != request_data.captchaanswer:
        del captcha_store[request_data.captchaid]
        raise HTTPException(status_code=400, detail="Incorrect CAPTCHA answer")
        
    del captcha_store[request_data.captchaid]

    if request_data.username == "admin" and request_data.password == "admin":
        access_token = create_access_token(data={"sub": "hardcoded_admin_id"})
        return {"accesstoken": access_token, "tokentype": "bearer"}
        
    if request_data.username == "user" and request_data.password == "user":
        access_token = create_access_token(data={"sub": "hardcoded_user_id"})
        return {"accesstoken": access_token, "tokentype": "bearer"}

    user_record = getuserbyusername(request_data.username)
    if not user_record:
        user_record = getuserbyemail(request_data.username)
        
    if not user_record:
        raise HTTPException(status_code=400, detail="Invalid username or password")
        
    if not pwd_context.verify(request_data.password, user_record["hashedpassword"]):
        raise HTTPException(status_code=400, detail="Invalid username or password")
        
    access_token = create_access_token(data={"sub": user_record["id"]})
    
    return {"accesstoken": access_token, "tokentype": "bearer"}

# --- Profile endpoints ---
@router.get("/profile", response_model=UserProfileResponse)
def get_user_profile(current_user: dict = Depends(get_current_user)):
    return UserProfileResponse(
        id=current_user["id"],
        username=current_user["username"],
        email=current_user["email"],
        createdat=current_user.get("createdat", ""),
        preferred_style=current_user.get("preferred_style", "auto"),
        gender=current_user.get("gender"),
        birthday=current_user.get("birthday")
    )

@router.put("/profile", response_model=UserProfileResponse)
def update_profile(request_data: UpdateProfileRequest, current_user: dict = Depends(get_current_user)):
    if len(request_data.username.strip()) < 5:
        raise HTTPException(status_code=400, detail="Username must be at least 5 characters long")
        
    existing_user = getuserbyusername(request_data.username)
    if existing_user and existing_user["id"] != current_user["id"]:
        raise HTTPException(status_code=400, detail="Username already taken by another user")

    # gender validation (simple allow None or one of the values)
    allowed_genders = {None, "male", "female", "walmart_bag", "ikea_bag", "coles_bag"}
    if request_data.gender not in allowed_genders:
        raise HTTPException(status_code=400, detail="Invalid gender value")

    updateuserprofile(
        current_user["id"],
        request_data.username,
        request_data.preferred_style,
        request_data.gender,
        request_data.birthday
    )
    
    return UserProfileResponse(
        id=current_user["id"],
        username=request_data.username,
        email=current_user["email"],
        createdat=current_user.get("createdat", ""),
        preferred_style=request_data.preferred_style,
        gender=request_data.gender,
        birthday=request_data.birthday
    )