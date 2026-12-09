/**
 * OmniConvert is a static, offline-first app. The Worker only serves the
 * prebuilt assets from dist/; every conversion runs in the browser.
 */
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request)
  },
}
