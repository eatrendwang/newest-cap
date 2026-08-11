import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppContext } from '../../context/AppContext'
import * as api from '../../services/api'
import ProfileModal from './ProfileModal'


vi.mock('../../services/api', () => ({
  fetchProfile: vi.fn(),
  updateProfile: vi.fn(),
}))


const profile = {
  id: 'user-1',
  username: 'student',
  email: 'student@example.com',
  gender: 'female',
  birthday: '2000-01-02',
}


function renderProfile(props = {}) {
  const updateUserInfo = vi.fn()
  const onClose = vi.fn()
  render(
    <AppContext.Provider value={{ updateUserInfo }}>
      <ProfileModal open onClose={onClose} {...props} />
    </AppContext.Provider>,
  )
  return { updateUserInfo, onClose }
}


describe('ProfileModal', () => {
  beforeEach(() => {
    api.fetchProfile.mockResolvedValue(profile)
    api.updateProfile.mockResolvedValue({ ...profile, username: 'student2' })
  })

  it('loads and updates the profile', async () => {
    const user = userEvent.setup()
    const { updateUserInfo } = renderProfile()
    await screen.findByDisplayValue('student')

    const username = screen.getByLabelText('Username')
    await user.clear(username)
    await user.type(username, 'student2')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith(expect.objectContaining({
      username: 'student2',
      gender: 'female',
      birthday: '2000-01-02',
    })))
    expect(updateUserInfo).toHaveBeenCalledWith('student2', 'auto')
    expect(screen.getByText('Profile updated successfully!')).toBeInTheDocument()
  })

  it('validates short usernames without calling the API', async () => {
    const user = userEvent.setup()
    renderProfile()
    const username = await screen.findByDisplayValue('student')
    await user.clear(username)
    await user.type(username, 'tiny')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(screen.getByText('Username must be at least 5 characters long')).toBeInTheDocument()
    expect(api.updateProfile).not.toHaveBeenCalled()
  })

  it('closes on Escape', async () => {
    const user = userEvent.setup()
    const { onClose } = renderProfile()
    await screen.findByRole('dialog')

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledOnce()
  })
})
