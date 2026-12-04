import { useSyncExternalStore } from 'react'

// Light / dark theme. The choice lives on <html data-theme="…"> (set before first paint by the
// inline script in index.html) and in localStorage, so every page, chart and scene agrees.
const KEY = 'rm.theme'

export function getTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

export function setTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Private mode: the theme still applies for this visit.
  }
}

export function toggleTheme() {
  setTheme(getTheme() === 'light' ? 'dark' : 'light')
}

function subscribe(callback) {
  const observer = new MutationObserver(callback)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

export function useTheme() {
  return useSyncExternalStore(subscribe, getTheme, () => 'dark')
}

// Colours for charts and canvases, which cannot read CSS classes.
export const CHART_COLORS = {
  dark: {
    axis: '#6B6B6B', axisStrong: '#8F8F8F', grid: '#272727', gridStrong: '#313131',
    cursor: 'rgba(255,255,255,0.04)', tooltipBg: '#181818', tooltipText: '#F5F5F5',
    tooltipShadow: '0 12px 32px -12px rgba(0,0,0,0.6)',
    blue: '#3C9BFF', violet: '#B57BFF', green: '#12b981', amber: '#f59e0b', red: '#ef4444',
    ringTrack: '#272727',
  },
  light: {
    axis: '#66748F', axisStrong: '#52607A', grid: '#C5CFE0', gridStrong: '#A9B5CA',
    cursor: 'rgba(19,32,58,0.05)', tooltipBg: '#EAEFF8', tooltipText: '#111B2E',
    tooltipShadow: '0 12px 32px -12px rgba(19,32,58,0.35)',
    blue: '#1F69D3', violet: '#6833C6', green: '#0E9F6E', amber: '#B2741A', red: '#C53030',
    ringTrack: '#C5CFE0',
  },
}

export function useChartColors() {
  return CHART_COLORS[useTheme()]
}
