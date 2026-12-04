import axios from 'axios'

const client = axios.create({
  baseURL: '/api',
  timeout: 180000,
  // No default Content-Type: axios sets application/json for plain objects
  // and multipart/form-data (with boundary) for FormData. Forcing it here
  // broke resume uploads with "Field required: body.file".
})

const token = import.meta.env.VITE_API_TOKEN
if (token) client.defaults.headers.common.Authorization = `Bearer ${token}`

// --- Token store -----------------------------------------------------------
const ACCESS_KEY = 'recruimate.access_token'
const REFRESH_KEY = 'recruimate.refresh_token'

export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS_KEY) || ''
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY) || ''
  },
  set({ access_token, refresh_token }) {
    if (access_token) localStorage.setItem(ACCESS_KEY, access_token)
    if (refresh_token) localStorage.setItem(REFRESH_KEY, refresh_token)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

// Attach the bearer token to every request.
client.interceptors.request.use((config) => {
  const access = tokens.access
  if (access) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${access}`
  }
  return config
})

// On 401, try one silent refresh before giving up.
let refreshing = null
client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    if (error?.response?.status !== 401 || original?._retried || !tokens.refresh) {
      return Promise.reject(error)
    }
    original._retried = true
    try {
      refreshing =
        refreshing ||
        client.post('/auth/refresh', { refresh_token: tokens.refresh }).then((r) => {
          refreshing = null
          tokens.set(r.data)
          return r.data.access_token
        })
      const access = await refreshing
      original.headers = original.headers || {}
      original.headers.Authorization = `Bearer ${access}`
      return client(original)
    } catch (e) {
      tokens.clear()
      return Promise.reject(e)
    }
  },
)

export function apiError(error) {
  const detail = error?.response?.data?.detail
  if (Array.isArray(detail)) {
    return detail.map((d) => d.msg || d.message || JSON.stringify(d)).join(', ')
  }
  if (typeof detail === 'string') return detail
  return error?.message || 'Something went wrong. Please try again.'
}

export const api = {
  health: () => client.get('/health').then((r) => r.data),

  // Auth
  authStatus: () => client.get('/auth/status').then((r) => r.data),
  register: (payload) => client.post('/auth/register', payload).then((r) => r.data),
  completeRegistration: (payload) => client.post('/auth/register/complete', payload).then((r) => r.data),
  verifyRegistration: (payload) => client.post('/auth/verify', payload).then((r) => r.data),
  login: (payload) => client.post('/auth/login', payload).then((r) => r.data),
  logout: () => {
    const refresh = tokens.refresh
    tokens.clear()
    return refresh
      ? client.post('/auth/logout', { refresh_token: refresh }).catch(() => {})
      : Promise.resolve()
  },
  me: () => client.get('/auth/me').then((r) => r.data),
  listSessions: () => client.get('/auth/sessions').then((r) => r.data),
  revokeSession: (id) => client.post(`/auth/sessions/${id}/revoke`).then((r) => r.data),
  changePassword: (payload) => client.post('/auth/change-password', payload).then((r) => r.data),

  // Resume
  uploadResume: (file, onProgress) => {
    const form = new FormData()
    form.append('file', file)
    return client
      .post('/resume/upload', form, {
        // Do NOT set Content-Type here: the browser must add the multipart
        // boundary. Setting it manually makes the server fail to parse the form.
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
        },
      })
      .then((r) => r.data)
  },
  getResume: () => client.get('/resume/profile').then((r) => r.data),
  getResumeById: (id) => client.get(`/resume/profile/${id}`).then((r) => r.data),
  listResumes: () => client.get('/resume').then((r) => r.data),
  // Fetch the original uploaded file as a Blob so it can be opened or saved.
  downloadResume: (id) => client.get(`/resume/${id}/download`, { responseType: 'blob' }).then((r) => r.data),
  deleteResume: (id) => client.delete(`/resume/${id}`).then((r) => r.data),

  // Jobs
  analyzeJob: (payload) => client.post('/jobs/analyze', payload).then((r) => r.data),
  listJobs: () => client.get('/jobs').then((r) => r.data),
  getJob: (id) => client.get(`/jobs/${id}`).then((r) => r.data),
  deleteJob: (id) => client.delete(`/jobs/${id}`).then((r) => r.data),

  // Job search: rank every posting by compatibility with a resume
  matchResumeToJobs: (resumeId) =>
    client
      .get('/jobs/match-resume', { params: resumeId ? { resume_id: resumeId } : {} })
      .then((r) => r.data),

  // Target job pool (per candidate)
  importJobs: (payload) => client.post('/jobs/pool/import', payload).then((r) => r.data),
  searchBoard: (payload) => client.post('/jobs/pool/search', payload).then((r) => r.data),
  addListingToPool: (payload) => client.post('/jobs/pool/import-single', payload).then((r) => r.data),

  // Jobs CLI integration (LinkedIn / Indeed / public boards) — read-only search
  cliStatus: () => client.get('/jobs-cli/status').then((r) => r.data),
  cliSearch: (payload) => client.post('/jobs-cli/search', payload).then((r) => r.data),
  cliJobDetail: (jobId) => client.get(`/jobs-cli/detail/${encodeURIComponent(jobId)}`).then((r) => r.data),
  cliImport: (listings) => client.post('/jobs-cli/import', { listings }).then((r) => r.data),
  cliSync: (payload) => client.post('/jobs-cli/sync', payload).then((r) => r.data),
  cliSyncStatus: (runId) => client.get(`/jobs-cli/sync/${runId}`).then((r) => r.data),
  cliListings: (params) => client.get('/jobs-cli/listings', { params }).then((r) => r.data),
  cliBookmarks: () => client.get('/jobs-cli/bookmarks').then((r) => r.data),
  cliBookmark: (jobPostingId, note) =>
    client.post('/jobs-cli/bookmark', { job_posting_id: jobPostingId, note }).then((r) => r.data),
  cliUnbookmark: (id) => client.delete(`/jobs-cli/bookmark/${id}`).then((r) => r.data),
  cliTrack: (jobPostingId, status) =>
    client.post('/jobs-cli/track', { job_posting_id: jobPostingId, status }).then((r) => r.data),
  listPool: () => client.get('/jobs/pool').then((r) => r.data),
  addToPool: (payload) => client.post('/jobs/pool/add', payload).then((r) => r.data),
  deletePoolJob: (id) => client.delete(`/jobs/pool/${id}`).then((r) => r.data),

  // Plan of approach + mock interview against a pool job
  generateGapForJob: (payload) => client.post('/skill-gaps/generate-for-job', payload).then((r) => r.data),
  createInterviewForJob: (payload) => client.post('/interviews/for-job', payload).then((r) => r.data),

  // Application pipeline
  listPipeline: (status) =>
    client.get('/pipeline', { params: status ? { status } : {} }).then((r) => r.data),
  trackJob: (payload) => client.post('/pipeline', payload).then((r) => r.data),
  updatePipelineEntry: (id, payload) =>
    client.patch(`/pipeline/${id}`, payload).then((r) => r.data),
  deletePipelineEntry: (id) => client.delete(`/pipeline/${id}`).then((r) => r.data),

  // Cross-pool insights + resume tailoring
  poolInsights: (resumeId) =>
    client
      .get('/jobs/pool/insights', { params: resumeId ? { resume_id: resumeId } : {} })
      .then((r) => r.data),
  generateGapForPool: (payload) =>
    client.post('/skill-gaps/generate-for-pool', payload).then((r) => r.data),
  tailorForJob: (jobId, resumeId) =>
    client
      .post('/jobs/tailor', null, {
        params: { job_id: jobId, ...(resumeId ? { resume_id: resumeId } : {}) },
      })
      .then((r) => r.data),
  tailorExport: (jobId, format, resumeId, variant) =>
    client
      .get(`/jobs/tailor/export`, { params: { job_id: jobId, format, resume_id: resumeId, variant }, responseType: 'blob' })
      .then((r) => r.data),

  // Compatibility / analysis
  analyzeCompatibility: (payload) => client.post('/compatibility/analyze', payload).then((r) => r.data),
  runAnalysis: (payload) => client.post('/analysis/run', payload).then((r) => r.data),
  listCompatibility: () => client.get('/compatibility').then((r) => r.data),
  getCompatibility: (id) => client.get(`/compatibility/${id}`).then((r) => r.data),

  // Skill gaps
  generateGap: (compatibilityId) =>
    client.post('/skill-gaps/generate', { compatibility_id: compatibilityId }).then((r) => r.data),
  listGaps: () => client.get('/skill-gaps').then((r) => r.data),
  getGap: (id) => client.get(`/skill-gaps/${id}`).then((r) => r.data),
  updateTask: (taskId, completed) =>
    client.patch(`/skill-gaps/tasks/${taskId}`, { completed }).then((r) => r.data),

  // Interviews
  interviewPrep: (payload) => client.post('/interviews/prep', payload).then((r) => r.data),
  createInterview: (payload) => client.post('/interviews', payload).then((r) => r.data),
  answerInterview: (id, answer) => client.post(`/interviews/${id}/answer`, { answer }).then((r) => r.data),
  completeInterview: (id) => client.post(`/interviews/${id}/complete`).then((r) => r.data),
  getInterview: (id) => client.get(`/interviews/${id}`).then((r) => r.data),
  listInterviews: () => client.get('/interviews').then((r) => r.data),
  // Voice (Pocket TTS text-to-speech)
  voiceList: () => client.get('/voice/voices').then((r) => r.data),
  voiceWarmup: (voice) => client.post('/voice/warmup', null, { params: { voice } }).then((r) => r.data),
  voiceSpeak: (text, voice) =>
    client.post('/voice/tts', { text, voice }, { responseType: 'blob', timeout: 45000 }).then((r) => r.data),
  deleteInterview: (id) => client.delete(`/interviews/${id}`).then((r) => r.data),

  // Dashboard
  getDashboard: () => client.get('/dashboard').then((r) => r.data),
  getAnalytics: () => client.get('/analytics').then((r) => r.data),

  // Providers
  getProviders: () => client.get('/providers').then((r) => r.data),
  getProviderHealth: () => client.get('/providers/health').then((r) => r.data),
  testProvider: (provider, model) =>
    client.post('/providers/test', { provider, model }).then((r) => r.data),
  getProviderModels: (provider) =>
    client.get('/providers/models', { params: { provider } }).then((r) => r.data),
  updateProvider: (payload) => client.put('/providers/configuration', payload).then((r) => r.data),
  updateRouting: (payload) => client.put('/providers/routing', payload).then((r) => r.data),
  getUsage: () => client.get('/providers/usage').then((r) => r.data),

  // Account
  getAccount: () => client.get('/account').then((r) => r.data),
  deleteAllData: () => client.delete('/account/data').then((r) => r.data),

  // Chatbot helper
  chatbotSelf: () => client.get('/chatbot/self').then((r) => r.data),
  chatbotReply: (payload) => client.post('/chatbot/reply', payload).then((r) => r.data),
}

export default api
