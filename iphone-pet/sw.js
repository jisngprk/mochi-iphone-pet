// Keep this worker at a stable URL. Generate the table from the allowlist
// with "node iphone-pet/test/release.mjs --stamp" for each new release.
// BEGIN SHELL
const RELEASE = '2026.12.12.3'
const SHELL = {
  "./": "14538e17080001b66d39e3528eaa870f879555d4aee3b808b6ff141182b68f3d",
  "./mobile.css": "4795f42892e5a8c9c83c7c5e0018d87d0cc081ef99c0276711b3ac0d59ac45b4",
  "./manifest.webmanifest": "a9092d200d4dc683cae72e6b52633687b462acd3c6247d229f72e2c169103be7",
  "./main.mjs": "4cf7b0a289c53a2a00bb3a281e6f734e426fb85a7633cef236216965b74198c8",
  "./core/gestures.mjs": "bcb6ceeae2754052f6e94d35c7923e5cb95b21ef73d9f5a08c0644612f795dbc",
  "./core/play.mjs": "e373ae85a87d5ab571262f7bbe94767b95116f2b71f9a44fa7a70676783c9a3a",
  "./core/save-format.mjs": "e92bc63f77913ea0f62f990e2a90cf12ea19f06c127a509acb8593ed1e5f653a",
  "./core/session.mjs": "0d974a5173a7d007d1c355d7d9d01d44f66cf9808e4bb2bd613457a8256e379f",
  "./adapters/legacy.mjs": "edfbc24c65ce2587a83421db7bbaf91f4e1fdd9c86570e87bacb0c0316bd0598",
  "./adapters/motion.mjs": "a1d88956972a3c45a5822b63132373b9a59fb2e8e7dbad21d6536bd0ff7948c0",
  "./adapters/store.mjs": "0daa3351ebf54cd88459235b88b0a8f62cab66765e50a1798b8889db587d3105",
  "./platform/demo-commerce.mjs": "72c7934d07a37269f1f740fae4f2bad8929c5eeae7951920032879c25b1fb4f8",
  "./platform/web/input.mjs": "9b7799efca364974500a407377c9ed02ff4b42e4a3d61e741266332fb6b39420",
  "./platform/web/lifecycle.mjs": "d22f66629457cb75cbe7a4665cbd0a94dedea24ea8275cd466c485ff4b2fc69f",
  "./platform/web/storage.mjs": "decc845fef35d2998b1f036dc83bbf4abf9270c152fc28b4384551c3b7dec7e8",
  "./platform/web/files.mjs": "1015e4e980f3e03a8a96f9ca6f94ec493f12ed396db6fe5ffb3cd718f788fb7b",
  "./platform/web/pwa.mjs": "82d58944aa89d3955082afae7266f26b2ef049d9109ae7aa4ad45aedf01bbf83",
  "./ui/copy.mjs": "cf2cd3f70c8fd79b3ad3e0ca3286da1fabc22dbb6acc1d56f78dab0c4306544d",
  "./ui/diagnostics.mjs": "69127c2d2ea5ee9cce6925e99c5589bddc79864671457504485df2668f70d803",
  "./ui/shop.mjs": "eee5101cd0ef71c38b64bd469155dddf1726151084e09b9b2c683a5eb1e011e5",
  "./ui/stage.mjs": "a6616085580116a45c05acfb3325451c70877fbd846ba06bcc6f54d7ceb73f42",
  "./ui/sheets.mjs": "69b072d3d129e9358b0f9c14a31d5e92b69f57d60e5e76f548429befc8e138d5",
  "./assets/pet.svg": "24a118988ee798dfda5e85a6e8d9bef9412c567e354c7c72bbd78985ac5232b7",
  "./assets/ambient.svg": "15419ab15ab1ddcef2ad291458ba46711d8b0c7abdbf2dfa641be79167d2a762",
  "./assets/room.svg": "58c6b511e33c95658415beff60e2968a08684477039081ce4d15504cf2496bfd",
  "./assets/floor.svg": "2f84c8a430714fb9385d8147e336610dcba3f82fc4a97a422ac1fbb09326f1ea",
  "./assets/ui.svg": "f0407fdfae156b3434a118e90d7f9183649a33d63379bea1cc4b78978c31e5bf",
  "./rig/pet-parts.mjs": "15c10f61cc3ef3e88d97bf389eb81e81b6679e5c9e6cf98a3056fbe1c53872c8",
  "./rig/partRig.mjs": "fddf4e60ef720b06d6148a837d2cd473772724c7cf61e1a65cb29d1d7a902469",
  "./rig/render.mjs": "d85fa9e6f83ae8344b04334854ee2dd59e6a348cfc1d6f7fd4f9f4f2f3e9eb19",
  "./rig/fallback.mjs": "849ad7a1c415cf87152751818402bc11fdbeb7de3e38b9d329d4c448815db076",
  "./assets/cat/manifest.json": "f273844be94f6561a09215c6021d2c7575f6ab26defd58291554f5616c298ced",
  "./assets/cat/parts/shadow.png": "b328d1278092c7c715383d35f053ed0e6fb5d5a181579abcba31f9c94e20318e",
  "./assets/cat/parts/tailBase.png": "0ed6b75a200a3a9b82d2c5eb6c845ea0720d83ae04b3b00c0e93c976993b55b9",
  "./assets/cat/parts/tailMid.png": "bd0c036b2a6583e949f6ca2e62341306964e637473b3862d3577201155b7f5bb",
  "./assets/cat/parts/tailTip.png": "73db4fa1157a73f2fd84fa56e5f4dea26b855cc29f8b0abd38792b00736c2cb3",
  "./assets/cat/parts/tailCream.png": "f3e082b628b57e1bfb7d893da8330d82bfc072e4a75c0e6291467175737b13be",
  "./assets/cat/parts/haunchL.png": "d5c8d17f59ed440df9761367844d3303428f1ee56f84e3c37d9b06619caa648d",
  "./assets/cat/parts/hindPawL.png": "e699416c12df1b58559868520c56358111156aa726e306bc2045549195dd270d",
  "./assets/cat/parts/haunchR.png": "1917858be5ddb001073967ceb2aafe72137b7ae477f60f1d7fc745898e7fea8f",
  "./assets/cat/parts/hindPawR.png": "b4142b4ccafaffb223d197d535a96eb8baa219ced33a4087c94acb3c6931ab47",
  "./assets/cat/parts/body.png": "62101c5047b08670b1c06a4f8ebbc4fd01297ac347baf5044cc3861e5bd30d82",
  "./assets/cat/parts/belly.png": "1bfb6769e0aecb890ffece5b16a251c317b2ecb0c76d0146e05bd4dc1c3fc707",
  "./assets/cat/parts/neck.png": "9bf34dd070a42832dcdf8f920b32663cd007d0c75e205d70f118fdd29d93c20e",
  "./assets/cat/parts/frontLegL.png": "351206d1abbe2725c6bebdba71d6fd5285bbbaad43920552a9057349e81637f3",
  "./assets/cat/parts/frontPawL.png": "88a42de0da047b8cd24580ea00753933b766acefb1a75c3b1866a811b28802c6",
  "./assets/cat/parts/frontLegR.png": "e56b64d1a1c337473c70d4814ffe65b2e52de5d804f2e1a1251e7f081afaf754",
  "./assets/cat/parts/frontPawR.png": "f39e748deb2c0ae65aa5a6127bbee96822b6ecbc3e7002c9815124a3feb62595",
  "./assets/cat/parts/chest.png": "aee6a66c1c4fee4cbfbef61818729ebcc0c8a2965be661859535378d1add1191",
  "./assets/cat/parts/costumeBody.png": "6847a3f62156158907c004b3410cdd56e89e3294e9d77b3953a0450214764139",
  "./assets/cat/parts/costumeNeck.png": "41f6f5cfc8dd19e0548f56bcc27619a94fba8c74a569625a1c041acfd91b7bb7",
  "./assets/cat/parts/earOuterL.png": "5f57548038837d4d4019c2588907323cc5d1424c7a77cb95ba863bef9d3140fc",
  "./assets/cat/parts/earInnerL.png": "93bd3dd2824b5b9687b95c0cac99137047800baf93e30d68cef6f9a854dc3ed7",
  "./assets/cat/parts/earTuftL.png": "e2bbb0b812682f04c64a9b6f9a3ef844b48dbec3a2bb001892d5b54a0198433b",
  "./assets/cat/parts/earOuterR.png": "0546b27abf656cca53b3604268ca58bb56324986c2b6022edd9df62e4ff3edd0",
  "./assets/cat/parts/earInnerR.png": "6ccea17739551cc92467064487500a39f810cf278e8a7843c4792baa8c054c47",
  "./assets/cat/parts/earTuftR.png": "db4837e3d0d989ee284d5dcc3a0807c42f4578d641746bb1c593727a9cdd390d",
  "./assets/cat/parts/head.png": "b7662bbee1a982064b31ab423a4f1d2c6353f9ea43a4a6db9c286a06d0cbbfbf",
  "./assets/cat/parts/cheekL.png": "0ca731bb76d5837c053d82713d4ed1dc7b3d7ac01321beed96cda9dddbf3248b",
  "./assets/cat/parts/cheekR.png": "1eddca17a2755f6361548746b01204accce0852fe1905e69cde0a7d057ff1fec",
  "./assets/cat/parts/stripeL.png": "772a7a0d69a86dac6b4f1ef38509c2d49a2d1e986e064d4b2cf9697b70603d11",
  "./assets/cat/parts/stripeM.png": "ec649deea331389ead789f80aea978bce7557ad03c889c405b35249ab1a8dfde",
  "./assets/cat/parts/stripeR.png": "cebe8aa347a7385199de920bcb6c5586c7428b04b8fe5e5566b4bf7235e422a3",
  "./assets/cat/parts/tuft.png": "f10fe95226f993404e3a129977fda04ebf5943d4ce054b489a55491e5017e0ad",
  "./assets/cat/parts/muzzle.png": "be34f14cdf155d670b499e631b09cfc42b446e62d563ce1aa2e82411f5eb52e2",
  "./assets/cat/parts/blushL.png": "988037da05c02c683d2964b58a61b15f6d959ce58add9a5a95d91bbf22c8d598",
  "./assets/cat/parts/blushR.png": "b08253b3f398d4a37c174ba44e9270945cbf1bf47791cea2cd536168d57a2b0b",
  "./assets/cat/parts/scleraL.png": "0c49f6b384d4ee3388ecb46977c2ba1c36d9c4d7094b13be64e0476124b02fef",
  "./assets/cat/parts/irisL.png": "1ff8c08fd3285270dddac7ccdd45104a202cefa0f204419dc2f5a8e343c035ce",
  "./assets/cat/parts/pupilL.png": "da8dfaef2ba251487e6bbb7d0defaf62f45ec3d5ded592f30dc7ebe15cfd9f45",
  "./assets/cat/parts/glintL.png": "795bdc917d41440992241cdd89908c95dd9e20c96cb9d8c0fa47bbf84531ddf9",
  "./assets/cat/parts/reflectionL.png": "3a91ca402e10fbe4206b9a35663ca84c67460c12f9fe1914b53c4e8b5c376707",
  "./assets/cat/parts/lowerLidL.png": "27e07ad839cd3a31312dd3714fce828d2fe56393749b133a183f76b0c46ed960",
  "./assets/cat/parts/upperLidL.png": "f2ae55568b3e6b111de7f54592c5a7b4d0c008607b2faa4a350e65adc5ecd129",
  "./assets/cat/parts/closedL.png": "b1a0056045ca68142c411825569060d1162d3c100941119f5ada0ced27161b0c",
  "./assets/cat/parts/browL.png": "8e594052d25907dede0bb52ac155a309a873cfcbd571e719d956a772608dde32",
  "./assets/cat/parts/scleraR.png": "fb495652681f4e2ff90e3b678613e4b0d49d05bcca005fa1a76b365102fce47a",
  "./assets/cat/parts/irisR.png": "8183e5cd57875b1ec1d3e56bb05b26555eea50def2ec554a645b2f960df6bdeb",
  "./assets/cat/parts/pupilR.png": "e0dc2171e52fe227fcbbda157e238e7e034148ff313a1b54bd6516669218a411",
  "./assets/cat/parts/glintR.png": "6e4e6b51cba84e4a94cb166f9f799986929546895146509e692478935d442dd1",
  "./assets/cat/parts/reflectionR.png": "0abf11060bec6824d45452383e42a620309a7f0ef6133a9d72615731571e65ef",
  "./assets/cat/parts/lowerLidR.png": "ecceb63abf2a4e494fbb2fea90300282214fc384c8efd6c42c32396dbe29d45c",
  "./assets/cat/parts/upperLidR.png": "296ef6603c8c804ab4531f0ceeef0e2544f7d670f3c2fd74b5ad5474ec6e5bb3",
  "./assets/cat/parts/closedR.png": "21e620038167a2fff179f0cd81595de232a1241283f8bf3457a1d30fc33e6eb4",
  "./assets/cat/parts/browR.png": "0a0370da00611e5df2be144292ee031648582821e36a1853639de05228abea14",
  "./assets/cat/parts/nose.png": "82a451147dcb16fa85576546da96e80b6551d142ca6837c73ad5c2731f1c52d2",
  "./assets/cat/parts/mouthClosed.png": "c607ab673ff76a5e48ccb9979a0bfa2f8d383f2abcf45cc078fef58c5f05ef3a",
  "./assets/cat/parts/mouthOpen.png": "06cf55270e87a8ea3f462771af779483ea16ea53868ed7a9b3cc75482f610c07",
  "./assets/cat/parts/tongue.png": "8282dec89d89648a9a2018ee3b9ea1fc839dd1ebb8a0ebc8e696ef9a02c042aa",
  "./assets/cat/parts/whiskersL.png": "e0020a23c8045f1fbbaa2ff0a59bf713b1ad5177c8e35c52cd099555862aea26",
  "./assets/cat/parts/whiskersR.png": "a5e54ab39b09ba54279cbb0443cdf928d3ede235f46d9fff1e99ea37d474fefe",
  "./assets/cat/parts/costumeHead.png": "6a450837404a69fe3489b1240c24fe6226ce41de1fa3707dacba3703e0733ed8",
  "./icons/apple-touch-icon.png": "c030a7958647e2f5348fca6d6c86b0d7f39b1f4d5bcd45b555213c8f73f3955b",
  "./icons/icon-192.png": "7d7322bdb79592ce209ce6c9946da88be2315da78db7676cc698a6880359a531",
  "./icons/icon-512.png": "087e740a654d6439881db63211c6005f947845908e80ad0ecf530206f07181c6",
  "../shared/items.js": "89be7cb641a84846a9357bd7790470b4e52e58789da1c50e65dcc21be31782a6",
  "../shared/store.js": "c6b53b183bcf23831c862d7f2c1e8b3955d649a0c7051ad36e788cb5f0aa715d",
  "../shared/featureCopy.js": "f4bf20d6a999faf723ef565c8b5a870b24f1a125f9eae90153161f3f1d3164b5",
  "../shared/experience.js": "c842cff367dfa1ac487dd9f1f9137755193e7e7edfae81aab6b6dfb9229084ca",
  "../shared/actions.js": "e9a432bc895b01cfba0938ff27acdd330e3a991474e1d6ae8e82547c76b236db",
  "../shared/sceneArt.js": "6e985dd391f9d095fac908abe2758b95d1a94409daf13cec543666c93f3f3ad5",
  "../shared/physics.js": "9272d7df01bf79323db8368b9c3a96831d7411f20e1fff8791b0b7a5eb99bb04",
  "../mvp/mover.js": "6c14ba7df3219bde04d14878234d4c7d4052924bcc5e71f4696bc4b5a409c7aa",
  "../pet/petRig.js": "1892a6eacc7335abe98347c947aec29a12086a28947d7fec6c56549601f61996",
  "../pet/petBrain.js": "04d055661457c45daf1e59a3b7fe4ced178ba99a361bbe3e7fbce5fcb83c41bf",
  "../pet/petPhoto.js": "8adfd5c2c73d05e3728f02c821f7185b4b2317d0a35287778385ca7eaa2d3823",
  "../shared/photoScene.js": "01e588b120b1f54758cf592b50209ca0d473a1bd71a54a11fdbaf2d8d096d277"
}
// END SHELL
const PREFIX = 'mochi-iphone-shell-'
const CACHE = PREFIX + RELEASE
const root = self.registration.scope
const urls = new Map(Object.entries(SHELL).map(([path, hash]) => [new URL(path, root).href, hash]))
const index = new URL('./index.html', root).href

function mimeMatches(url, response) {
  const type = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase()
  if (url === root) return type === 'text/html'
  if (url.endsWith('.css')) return type === 'text/css'
  if (url.endsWith('.svg')) return type === 'image/svg+xml'
  if (url.endsWith('.png')) return type === 'image/png'
  if (url.endsWith('.json')) return type === 'application/json'
  if (url.endsWith('.webmanifest')) return ['application/manifest+json', 'application/json'].includes(type)
  return ['text/javascript', 'application/javascript'].includes(type)
}

async function verified(url, response) {
  if (!response || response.status !== 200 || !mimeMatches(url, response)) return false
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') === urls.get(url)
}

async function network(url) {
  const res = await fetch(url, { cache: 'no-store', mode: 'same-origin', redirect: 'error' })
  if (!await verified(url, res)) throw new Error('invalid-shell-file')
  return res
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Validate all bytes before creating a cache. A missing dependency
    // must leave both the current release and its users intact.
    const entries = await Promise.all(Array.from(urls.keys(), async url => [url, await network(url)]))
    const existed = await caches.has(CACHE)
    const cache = await caches.open(CACHE)
    if (existed) {
      // A rollback can reuse a previous release number, never replace
      // different content under an active name.
      for (const [url] of entries) {
        const previous = await cache.match(url)
        if (previous && !await verified(url, previous)) throw new Error('release-conflict')
      }
    }
    try {
      for (const [url, res] of entries) await cache.put(url, res)
    } catch (error) {
      if (!existed) await caches.delete(CACHE)
      throw error
    }
  })())
})

async function read(cache, url) {
  const cached = await cache.match(url)
  if (await verified(url, cached)) return cached
  const res = await network(url)
  await cache.put(url, res.clone())
  return res
}

async function complete(navigation = false) {
  const cache = await caches.open(CACHE)
  // A missing texture can be handled by the verified side-view fallback.
  // Status and update checks still require the entire hashed release.
  const checks = [...urls.keys()].filter(url => !navigation || !url.startsWith(root + 'assets/cat/'))
  await Promise.all(checks.map(url => read(cache, url)))
  return true
}

function unavailable(request) {
  const ja = request.headers.get('accept-language')?.toLowerCase().startsWith('ja')
  const message = ja ? 'インターネットに接続して、もう一度開いてください。' : 'Connect to the internet to reopen Mochi.'
  const retry = ja ? 'もう一度試す' : 'Try again'
  return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mochi</title><h1>Mochi</h1><p>' + message + '</p><a href="./">' + retry + '</a>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}

self.addEventListener('fetch', event => {
  const req = event.request
  const url = req.url === index ? root : req.url
  if (req.method !== 'GET' || !urls.has(url)) return
  event.respondWith((async () => {
    try {
      if (url === root && req.mode === 'navigate') await complete(true)
      return await read(await caches.open(CACHE), url)
    } catch {
      return req.mode === 'navigate' ? unavailable(req) : Response.error()
    }
  })())
})

async function keepPrevious() {
  const names = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== CACHE)
  const pending = self.registration.waiting || self.registration.installing
  if (!pending) await Promise.all(names.slice(0, -1).map(n => caches.delete(n)))
}

self.addEventListener('message', event => {
  const port = event.ports[0]
  const source = event.source
  if (!source?.url.startsWith(root) || !port) return
  event.waitUntil((async () => {
    const msg = event.data
    if (msg?.type === 'activate-update') {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (windows.some(c => c.id !== source.id && c.url.startsWith(root))) {
        port.postMessage({ error: 'otherTab' })
        return
      }
      await complete()
      port.postMessage({ activating: true })
      await self.skipWaiting()
    } else if (msg?.type === 'status') {
      const ok = msg.release === RELEASE && await complete()
      if (ok && msg.claim) await self.clients.claim()
      if (ok && msg.booted) await keepPrevious()
      port.postMessage({ release: RELEASE, complete: ok })
    }
  })().catch(() => port.postMessage({ release: RELEASE, complete: false, error: 'offlineError' })))
})
