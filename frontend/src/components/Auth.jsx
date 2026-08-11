import { useState, useEffect } from 'react'
import { useApp } from '../context/AppContext'
import { sendCode, registerUser, loginUser, fetchCaptcha, sendForgotCode, resetPassword } from '../services/api'
import './Auth.css'

export default function Auth() {
  const { login } = useApp()
  
  const [isloginmode, setIsloginmode] = useState(true)
  const [isforgotmode, setIsforgotmode] = useState(false)
  
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [newpassword, setNewpassword] = useState('')
  const [verifycode, setVerifycode] = useState('')
  
  const [captchadata, setCaptchadata] = useState(null)
  const [captchaanswer, setCaptchaanswer] = useState('')
  
  const [countdown, setCountdown] = useState(0)
  const [errormessage, setErrormessage] = useState('')
  const [successmessage, setSuccessmessage] = useState('')
  const [isloading, setIsloading] = useState(false)

  const loadcaptcha = async () => {
    try {
      const data = await fetchCaptcha()
      setCaptchadata(data)
      setCaptchaanswer('')
    } catch (error) {
      setErrormessage('Failed to load captcha')
    }
  }

  useEffect(() => {
    if (isloginmode && !isforgotmode) {
      loadcaptcha()
    }
  }, [isloginmode, isforgotmode])

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [countdown])

  const handlesendcode = async () => {
    if (!email) {
      setErrormessage('Please enter your email first')
      return
    }
    setErrormessage('')
    try {
      if (isforgotmode) {
        await sendForgotCode(email)
      } else {
        await sendCode(email)
      }
      setSuccessmessage('Verification code sent, please check your email!')
      setCountdown(60)
    } catch (error) {
      setErrormessage(error.message || 'Failed to send, please try again')
    }
  }

  const handlesubmit = async (e) => {
    e.preventDefault()
    setErrormessage('')
    setSuccessmessage('')

    // Password reset flow.
    if (isforgotmode) {
      if (newpassword.length < 6) {
        setErrormessage('New password must be at least 6 characters long')
        return
      }
      setIsloading(true)
      try {
        await resetPassword(email, verifycode, newpassword)
        setSuccessmessage('Password reset successfully! Please log in with your new password.')
        setIsforgotmode(false)
        setIsloginmode(true)
        setPassword('')
        setNewpassword('')
        setVerifycode('')
      } catch (error) {
        setErrormessage(error.message || 'Failed to reset password')
      } finally {
        setIsloading(false)
      }
      return
    }

    // Mirror backend registration constraints for immediate feedback.
    if (!isloginmode) {
      if (username.trim().length < 5) {
        setErrormessage('Username must be at least 5 characters long')
        return
      }
      if (password.length < 6) {
        setErrormessage('Password must be at least 6 characters long')
        return
      }
    }

    setIsloading(true)

    try {
      if (isloginmode) {
        if (!captchadata || !captchaanswer) {
          setErrormessage('Please calculate the math captcha')
          setIsloading(false)
          return
        }
        const response = await loginUser(username, password, captchadata.captchaid, captchaanswer)
        login(response.accesstoken, username)
      } else {
        await registerUser(email, username, password, verifycode)
        setSuccessmessage('Registration successful! Please switch to login.')
        setIsloginmode(true)
        setVerifycode('')
      }
    } catch (error) {
      setErrormessage(error.message || (isloginmode ? 'Login failed' : 'Registration failed'))
      if (isloginmode) {
        loadcaptcha()
      }
    } finally {
      setIsloading(false)
    }
  }

  const getCardTitle = () => {
    if (isforgotmode) return 'Reset Password'
    return isloginmode ? 'Welcome Back' : 'Create New Account'
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>{getCardTitle()}</h2>
        
        {errormessage && <div className="auth-alert auth-error">{errormessage}</div>}
        {successmessage && <div className="auth-alert auth-success">{successmessage}</div>}

        <form onSubmit={handlesubmit} className="auth-form">
          {/* Email is required for registration and password reset. */}
          {(!isloginmode || isforgotmode) && (
            <div className="form-group">
              <label>Email Address</label>
              <input 
                type="email" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                placeholder="name@example.com"
                required
              />
            </div>
          )}

          {/* Account name is used for login and registration. */}
          {!isforgotmode && (
            <div className="form-group">
              <label>{isloginmode ? 'Username or Email' : 'Username'}</label>
              <input 
                type="text" 
                value={username} 
                onChange={(e) => setUsername(e.target.value)} 
                placeholder={isloginmode ? "Enter your account" : "At least 5 characters"}
                minLength={!isloginmode ? 5 : undefined}
                required 
              />
              {!isloginmode && (
                <small style={{ color: '#666', fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>
                  * Username must be at least 5 characters long.
                </small>
              )}
            </div>
          )}

          {/* Password field for login and registration. */}
          {!isforgotmode && (
            <div className="form-group">
              <label>Password</label>
              <input 
                type="password" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                placeholder={isloginmode ? "••••••••" : "At least 6 characters"}
                minLength={!isloginmode ? 6 : undefined}
                required 
              />
              {!isloginmode && (
                <small style={{ color: '#666', fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>
                  * Password must be at least 6 characters long.
                </small>
              )}
            </div>
          )}

          {/* New password field for password reset only. */}
          {isforgotmode && (
            <div className="form-group">
              <label>New Password</label>
              <input 
                type="password" 
                value={newpassword} 
                onChange={(e) => setNewpassword(e.target.value)} 
                placeholder="At least 6 characters"
                minLength={6}
                required 
              />
              <small style={{ color: '#666', fontSize: '0.8rem', marginTop: '4px', display: 'block' }}>
                * Password must be at least 6 characters long.
              </small>
            </div>
          )}

          {/* Login requires a short-lived math CAPTCHA. */}
          {isloginmode && !isforgotmode && (
            <div className="form-group verify-group">
              <label>Math Captcha (Click image to refresh)</label>
              <div className="verify-input-wrapper" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <input 
                  type="text" 
                  value={captchaanswer} 
                  onChange={(e) => setCaptchaanswer(e.target.value)} 
                  placeholder="Result?"
                  required
                  style={{ flex: 1 }}
                />
                {captchadata && (
                  <img 
                    src={captchadata.captchaimage} 
                    alt="captcha" 
                    onClick={loadcaptcha}
                    style={{ cursor: 'pointer', height: '42px', borderRadius: '4px', border: '1px solid #ccc' }}
                    title="Click to refresh"
                  />
                )}
              </div>
            </div>
          )}

          {/* Registration and password reset require an email code. */}
          {(!isloginmode || isforgotmode) && (
            <div className="form-group verify-group">
              <label>Verification Code</label>
              <div className="verify-input-wrapper">
                <input 
                  type="text" 
                  value={verifycode} 
                  onChange={(e) => setVerifycode(e.target.value)} 
                  placeholder="6-digit code"
                  required
                />
                <button 
                  type="button" 
                  className="btn-sendcode" 
                  onClick={handlesendcode} 
                  disabled={countdown > 0}
                >
                  {countdown > 0 ? `${countdown}s later` : 'Send Code'}
                </button>
              </div>
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={isloading}>
            {isloading ? 'Processing...' : (isforgotmode ? 'Reset Password' : (isloginmode ? 'Login' : 'Register'))}
          </button>
        </form>

        {/* Links for switching between authentication modes. */}
        {isloginmode && !isforgotmode && (
          <p className="auth-switch" style={{ marginTop: '10px' }}>
            <span 
              style={{ display: 'block', marginBottom: '8px', color: '#646cff', cursor: 'pointer' }}
              onClick={() => {
                setIsforgotmode(true)
                setErrormessage('')
                setSuccessmessage('')
              }}
            >
              Forgot password?
            </span>
            Don't have an account?{' '}
            <span onClick={() => {
              setIsloginmode(false)
              setErrormessage('')
              setSuccessmessage('')
            }}>
              Sign up
            </span>
          </p>
        )}

        {(!isloginmode || isforgotmode) && (
          <p className="auth-switch">
            Already have an account?{' '}
            <span onClick={() => {
              setIsloginmode(true)
              setIsforgotmode(false)
              setErrormessage('')
              setSuccessmessage('')
            }}>
              Sign in
            </span>
          </p>
        )}
      </div>
    </div>
  )
}
