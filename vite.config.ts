import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Mirror production Apache rewrites (^privacy/?$ -> privacy.html, ^terms/?$ -> terms.html)
 * in Vite dev and preview servers so clean legal URLs work locally too.
 */
function staticLegalRoutes(): Plugin {
  const rewriteMap: Record<string, string> = {
    '/privacy': '/privacy.html',
    '/privacy/': '/privacy.html',
    '/terms': '/terms.html',
    '/terms/': '/terms.html',
  }

  const installMiddleware = (middlewares: {
    use: (fn: (req: { url?: string }, _res: unknown, next: () => void) => void) => void
  }) => {
    middlewares.use((req, _res, next) => {
      const rawUrl = req.url ?? ''
      const [pathname, search = ''] = rawUrl.split('?')
      const target = rewriteMap[pathname]
      if (target) {
        req.url = search ? `${target}?${search}` : target
      }
      next()
    })
  }

  return {
    name: 'static-legal-routes',
    configureServer(server) {
      installMiddleware(server.middlewares)
    },
    configurePreviewServer(server) {
      installMiddleware(server.middlewares)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_')
  const phpTarget = env.VITE_PHP_TARGET || 'http://127.0.0.1:8080'

  return {
    plugins: [react(), staticLegalRoutes()],
    server: {
      proxy: {
        '/api': phpTarget,
        '/fanart-media': phpTarget,
        '/screenshots-media': phpTarget,
        '/ai-media': phpTarget,
        '/cards-media': phpTarget,
      },
    },
  }
})
