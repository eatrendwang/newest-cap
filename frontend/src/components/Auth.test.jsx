import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppContext } from '../context/AppContext'
import Auth from './Auth'
import * as api from '../services/api'


vi.mock('../services/api', () => ({
  fetchCaptcha: vi.fn(),
  loginUser: vi.fn(),
  sendCode: vi.fn(),
  registerUser: vi.fn(),
  sendForgotCode: vi.fn(),
  resetPassword: vi.fn(),
}))


function renderAuth(login = vi.fn()) {
  render(<AppContext.Provider value={{ login }}><Auth /></AppContext.Provider>)
  return login
}


describe('Auth', () => {
  beforeEach(() => {
    api.fetchCaptcha.mockResolvedValue({
      captchaid: 'captcha-1',
      captchaimage: 'data:image/svg+xml;base64,abc',
    })
  })

  it('loads a CAPTCHA and completes login', async () => {
    const user = userEvent.setup()
    const login = renderAuth()
    api.loginUser.mockResolvedValue({ accesstoken: 'token-1' })
    await screen.findByAltText('captcha')

    await user.type(screen.getByPlaceholderText('Enter your account'), 'student')
    await user.type(screen.getByPlaceholderText('••••••••'), 'secret')
    await user.type(screen.getByPlaceholderText('Result?'), '4')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    await waitFor(() => expect(login).toHaveBeenCalledWith('token-1', 'student'))
  })

  it('validates registration constraints before calling the API', async () => {
    const user = userEvent.setup()
    renderAuth()
    await user.click(screen.getByText('Sign up'))
    await user.type(screen.getByPlaceholderText('name@example.com'), 'new@example.com')
    await user.type(screen.getByPlaceholderText('At least 5 characters'), 'tiny')
    await user.type(screen.getByPlaceholderText('At least 6 characters'), 'secret')
    await user.type(screen.getByPlaceholderText('6-digit code'), '123456')

    await user.click(screen.getByRole('button', { name: 'Register' }))

    expect(screen.getByText('Username must be at least 5 characters long')).toBeInTheDocument()
    expect(api.registerUser).not.toHaveBeenCalled()
  })

  it('switches to password reset and sends the correct email request', async () => {
    const user = userEvent.setup()
    api.sendForgotCode.mockResolvedValue({ message: 'sent' })
    renderAuth()
    await user.click(screen.getByText('Forgot password?'))
    await user.type(screen.getByPlaceholderText('name@example.com'), 'student@example.com')

    await user.click(screen.getByRole('button', { name: 'Send Code' }))

    await waitFor(() => expect(api.sendForgotCode).toHaveBeenCalledWith('student@example.com'))
    expect(screen.getByText(/Verification code sent/)).toBeInTheDocument()
  })
})
