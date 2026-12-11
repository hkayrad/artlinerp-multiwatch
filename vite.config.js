import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
/**
 * Mirror production Apache rewrites (^privacy/?$ -> privacy.html, ^terms/?$ -> terms.html)
 * in Vite dev and preview servers so clean legal URLs work locally too.
 */
function staticLegalRoutes() {
    var rewriteMap = {
        '/privacy': '/privacy.html',
        '/privacy/': '/privacy.html',
        '/terms': '/terms.html',
        '/terms/': '/terms.html',
    };
    var installMiddleware = function (middlewares) {
        middlewares.use(function (req, _res, next) {
            var _a;
            var rawUrl = (_a = req.url) !== null && _a !== void 0 ? _a : '';
            var _b = rawUrl.split('?'), pathname = _b[0], _c = _b[1], search = _c === void 0 ? '' : _c;
            var target = rewriteMap[pathname];
            if (target) {
                req.url = search ? "".concat(target, "?").concat(search) : target;
            }
            next();
        });
    };
    return {
        name: 'static-legal-routes',
        configureServer: function (server) {
            installMiddleware(server.middlewares);
        },
        configurePreviewServer: function (server) {
            installMiddleware(server.middlewares);
        },
    };
}
// https://vite.dev/config/
export default defineConfig(function (_a) {
    var mode = _a.mode;
    var env = loadEnv(mode, '.', 'VITE_');
    var phpTarget = env.VITE_PHP_TARGET || 'http://127.0.0.1:8080';
    return {
        plugins: [react(), staticLegalRoutes()],
        server: {
            proxy: {
                '/api': phpTarget,
                '/fanart-media': phpTarget,
                '/screenshots-media': phpTarget,
                '/cards-media': phpTarget,
            },
        },
    };
});
