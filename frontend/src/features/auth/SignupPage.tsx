import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../../lib/api-client'
import { useAuth } from './AuthContext'

export function SignupPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)

  function validate(): string[] {
    const found: string[] = []
    if (name.trim().length === 0) {
      found.push('enter your name')
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      found.push('enter a valid email address')
    }
    if (password.length < 8) {
      found.push('the password needs at least 8 characters')
    }
    return found
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validate()
    setErrors(found)
    if (found.length > 0) {
      return
    }
    setSubmitting(true)
    try {
      await signUp(name.trim(), email, password)
      navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.details && err.details.length > 0) {
        setErrors(err.details.map((detail) => detail.message))
      } else {
        setErrors([err instanceof ApiError ? err.message : 'could not reach the server, try again'])
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-semibold">create an account</h1>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="name" className="block text-sm font-medium">
              name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              className="mt-1 w-full rounded border border-slate-300 px-3 py-2 focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="signup-email" className="block text-sm font-medium">
              email
            </label>
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              className="mt-1 w-full rounded border border-slate-300 px-3 py-2 focus:border-slate-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="signup-password" className="block text-sm font-medium">
              password
            </label>
            <input
              id="signup-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              className="mt-1 w-full rounded border border-slate-300 px-3 py-2 focus:border-slate-500 focus:outline-none"
            />
          </div>
          {errors.length > 0 ? (
            <ul role="alert" className="list-disc space-y-1 rounded bg-red-50 px-5 py-2 text-sm text-red-700">
              {errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded bg-slate-800 px-3 py-2 text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {submitting ? 'creating account...' : 'sign up'}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-600">
          already have an account?{' '}
          <Link to="/login" className="text-slate-900 underline">
            log in
          </Link>
        </p>
      </div>
    </main>
  )
}
