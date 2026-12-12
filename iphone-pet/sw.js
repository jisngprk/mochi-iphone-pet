// Keep this worker at a stable URL. Generate the table from the allowlist
// with "node iphone-pet/test/release.mjs --stamp" for each new release.
// BEGIN SHELL
const RELEASE = '2026.12.12.4'
const SHELL = {
  "./": "e0682dfcba749c31a25d046a9b37bc4ac79df1502223ac76172cf60d1c9539a1",
  "./mobile.css": "8d0568ab9d237a102b5b2829535fcd9581df0f5069fdde5d0cbf20ec7284890c",
  "./manifest.webmanifest": "a9092d200d4dc683cae72e6b52633687b462acd3c6247d229f72e2c169103be7",
  "./main.mjs": "710924dd72858b7af3a8d9c8886462c9c71fe9c21e4e90b55110857fd2b143ae",
  "./core/gestures.mjs": "bcb6ceeae2754052f6e94d35c7923e5cb95b21ef73d9f5a08c0644612f795dbc",
  "./core/play.mjs": "e00fa3efbff95bc69a9563faedeb1c3f06815ec5bd0c571aa4fb8afe2d63401b",
  "./core/save-format.mjs": "e92bc63f77913ea0f62f990e2a90cf12ea19f06c127a509acb8593ed1e5f653a",
  "./core/session.mjs": "d8c4fecdad317f56e186c8881ab5cb7e7697a90292dd937c174537e8ba276758",
  "./adapters/legacy.mjs": "edfbc24c65ce2587a83421db7bbaf91f4e1fdd9c86570e87bacb0c0316bd0598",
  "./adapters/motion.mjs": "a96bd833a6332f0e741e9d74afe85035f4e0673c18e42dd85a38213ee3f47466",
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
  "./ui/stage.mjs": "98a8e9003b5092e27c3226a43ef0620d84636607806d63a04aff5ed0074ae6b3",
  "./ui/sheets.mjs": "69b072d3d129e9358b0f9c14a31d5e92b69f57d60e5e76f548429befc8e138d5",
  "./assets/pet.svg": "24a118988ee798dfda5e85a6e8d9bef9412c567e354c7c72bbd78985ac5232b7",
  "./assets/ambient.svg": "15419ab15ab1ddcef2ad291458ba46711d8b0c7abdbf2dfa641be79167d2a762",
  "./assets/room.svg": "58c6b511e33c95658415beff60e2968a08684477039081ce4d15504cf2496bfd",
  "./assets/floor.svg": "2f84c8a430714fb9385d8147e336610dcba3f82fc4a97a422ac1fbb09326f1ea",
  "./assets/ui.svg": "f0407fdfae156b3434a118e90d7f9183649a33d63379bea1cc4b78978c31e5bf",
  "./rig/pet-parts.mjs": "65823e9d104d45d94d96e60cc3cb4620c227e98c1a8a5bdc685373dc156ca448",
  "./rig/partRig.mjs": "23d9c06df39b51ddf061cb1869b4fcc65cecf2c9aac30f2037b0a6487f3809dd",
  "./rig/render.mjs": "80c2eb3f959066904c5c7d19f8e8b6db05284c181021e96c8b4ad6c77bfd7c74",
  "./rig/fallback.mjs": "c9bf0f78210ff3ef012066f34a4a10a481515282354e72aa4968fa589309db83",
  "./rig/ffd.mjs": "b20641a3506c322142ba6c0ce1772fcc4784dc766c50771fed75260a090a3e6a",
  "./rig/surfaces.mjs": "541325142217faddda3749aa8101b0ec6c5a83f880e67f4c84c183f1c6f62664",
  "./rig/gait.mjs": "48cd100d290473f3c4bbdd894df1a39b6e86de6cd847825d04f53db405fef9ab",
  "./rig/walk.mjs": "ca2a71df888cd8de44588e0ca8affab84e39496a10bd107a495481758c976fff",
  "../shared/bezier.js": "884d19eb324d9fc0afa577b21f134f566e9e4f90e2f0603235bc3f210adf4913",
  "./assets/cat-v2/manifest.json": "a5314b78e08f89bec7f5b42817d1bf55ba40fab480d77a9af8cd4d24c457fbb7",
  "./assets/cat-v2/parts/shadow.png": "7629e4bebdbf6c16ca9ec3d8d17a47923a9d3afd75afcbcdb9a417b0899aefd6",
  "./assets/cat-v2/parts/tailBase.png": "396543505ac8e1553b1de781f5eaebbe06a814d0cd19295aff6850bc5bdc7d4b",
  "./assets/cat-v2/parts/tailMid.png": "c470b154ab73887e99fbda63efcbf904850ea82c079001a3fd2508ec6b8cf68b",
  "./assets/cat-v2/parts/tailTip.png": "5a5477ca44445b87f1431fcf56d071b68cab981b6d0a3e9f13ff501cf79dd2e1",
  "./assets/cat-v2/parts/tailCream.png": "552c71b9ebdd160c9c6220c15185365ea0ed2703ab0fa9c0f68162e7eeac6e15",
  "./assets/cat-v2/parts/haunchL.png": "0eade87cf979460cff3b3692c016fea1ce9cff82435b144e06e2005551a635a8",
  "./assets/cat-v2/parts/hindPawL.png": "4069feb601fc917d784b3772a71b56ff03b4889a8b384b204f6f7ec8a84da4b7",
  "./assets/cat-v2/parts/haunchR.png": "22eed810b88318bb4cd092698a40893af8a6f806cfb27737d99135fb37201f23",
  "./assets/cat-v2/parts/hindPawR.png": "45acc55b7042ffedfd11a16fa1aba3eb5d0219e79f9ae9f2e8e5789135dc3bbc",
  "./assets/cat-v2/parts/body.png": "97c3b26bc7af8b24c94de70dd5fcfaa9b28e0aa39b2e2ec8d3b3a8d8b3b0890e",
  "./assets/cat-v2/parts/belly.png": "a89a994db846d4a2c8f4c3a2c7d448ddc9b06c7b84a10566472cc02af11a1988",
  "./assets/cat-v2/parts/neck.png": "72f6f45f15ef47e13817c032e9f18cdb023baf4f1ba2b875e41d3343ff6772ee",
  "./assets/cat-v2/parts/frontLegL.png": "d852161a06f5cf9b277c91ab8935098bf0e19b617121c03a872b6e3f84dc10bb",
  "./assets/cat-v2/parts/frontPawL.png": "44f9a5120c999bc908dfb7f9c48b7bd0d0ddf353468cce38fa81de04ff4386a1",
  "./assets/cat-v2/parts/frontLegR.png": "1c17064651032c8f2714421b96b18d876ea1186d91d664ff8a92f28aff7f8e28",
  "./assets/cat-v2/parts/frontPawR.png": "4488ba00b877e598da75599ce88cf9b16810fe9555511998858b2ed5996a13d8",
  "./assets/cat-v2/parts/chest.png": "45bbb4dbf2c9cc7406f6c3921dbe0181e0a9f88761e8225b135f6d879a6065da",
  "./assets/cat-v2/parts/costumeBody.png": "9c8823ab7f96e62dfe715b5c4aea7613daa431d8b295db77b2c3b87c0b6cf7ce",
  "./assets/cat-v2/parts/walkTail.png": "6423f5c0b61b3dbc67820e9cb4639edbff65cf5385bccbaaee1b54c45c126f99",
  "./assets/cat-v2/parts/walkHindFarUpper.png": "bf3377c13a121d881e88b5e8679679dc2e1bb67c6b414fd7d118f817d099de19",
  "./assets/cat-v2/parts/walkHindFarLower.png": "9b3ad39bdd99370b3539001e6586fdbee988860e77270f963ae03f40b9b0cb09",
  "./assets/cat-v2/parts/walkHindFarPaw.png": "d4357e7425cd93c31ada36984cb7341a6e4cf5e246ab5e8b5202317aaa329581",
  "./assets/cat-v2/parts/walkFrontFarUpper.png": "108338970a689070b9b5d1390162ab7c9e7dc00f77d197bcfa7014a402fd3bcd",
  "./assets/cat-v2/parts/walkFrontFarLower.png": "aa66d7d433b5f926391792675d7429cb1b46a8f1cccb1adb7cfec1ba59847887",
  "./assets/cat-v2/parts/walkFrontFarPaw.png": "99b45ab40ebfdcf23c8f136171237793def1ddbd387a594391a23c375f12ec33",
  "./assets/cat-v2/parts/walkBody.png": "4d020084a178a9ce2e8a0c6c9621e3948ea4b254884b3377a5270dd794430cc6",
  "./assets/cat-v2/parts/walkHindNearUpper.png": "6be931c1f988c4d5cd321bb53e2d6eecff6b72420f3e07f517c2e930200f8ec6",
  "./assets/cat-v2/parts/walkHindNearLower.png": "dee5ccd82d4007601aaae903948581ba358fad92fcc95614b4704ec82948020e",
  "./assets/cat-v2/parts/walkHindNearPaw.png": "3c1260fbae617a2bf6a16eb6c2be7b03092fcbc8f168c1be903d5f0cb95f27c5",
  "./assets/cat-v2/parts/walkFrontNearUpper.png": "3416c956b38c8adeab10fa5b11be3b8f28d31f051b9f344200d8a6f8ca22e141",
  "./assets/cat-v2/parts/walkFrontNearLower.png": "382110667b5dea9c8790385095cc7e37e0ea158268eeae9140bdad31c7ae71c9",
  "./assets/cat-v2/parts/walkFrontNearPaw.png": "a9a1db611d1b481e794cb530c67f1c0e11512cebc261337e5e88e9deb205e7f6",
  "./assets/cat-v2/parts/costumeNeck.png": "23fa9744fe7e00d11770aab20b47e4f84094eec612e294cf2bac82c2c3599c8f",
  "./assets/cat-v2/parts/head.png": "25d69370e4763dc00fc9535df649686d53b2d301973f6781d64a17f38492463f",
  "./assets/cat-v2/parts/cheekL.png": "0a4529444dc2401e498694357a08cdefecb4a08204940c7b4d6d46da37fe5169",
  "./assets/cat-v2/parts/cheekR.png": "9831c5d8283b8ec5f4d3f7375a8c1a099199f5d8d3234a13bf80940ea6474b3d",
  "./assets/cat-v2/parts/tuft.png": "821777a121194a5242e4734e3cf519cbd4827e10668ae5461128263fe9a24751",
  "./assets/cat-v2/parts/stripeL.png": "604bebe0c5219b6ea7c5338f0023904d3cade684df63a9b934133c559a62344a",
  "./assets/cat-v2/parts/stripeM.png": "df818f878bb3f72272573bd81d59cbd48f016a1f9019dafc98dc5217b7895374",
  "./assets/cat-v2/parts/stripeR.png": "fe372b8e8e7fab54107a72fe22243b23fd6ced4f5a44bdaaebd57b3e29ce9731",
  "./assets/cat-v2/parts/muzzle.png": "3b7c431b026e19163e5d4b7b0a67253636bd2852487b32802aaf5cda6c883619",
  "./assets/cat-v2/parts/earOuterL.png": "4d7f12aa50969d15f2f8555d49f07d1935477802609b968ce5739bee8888e208",
  "./assets/cat-v2/parts/earInnerL.png": "550ec7fc7ce8ebcd273a82ade684ebace37e366acba9eed9d706cc77a8f68147",
  "./assets/cat-v2/parts/earTuftL.png": "ff6670ec7ba2c0f6a4d6ac3b80c2db80b0f40c743f541906926d10d46bb387e2",
  "./assets/cat-v2/parts/earOuterR.png": "209643b0aaf4cb8588a77885b337e4b825e660a9871849ad2b46d81a9980b8eb",
  "./assets/cat-v2/parts/earInnerR.png": "cb5650ff388f6f6c4abad138452041b8524546584f9caccd06534637dae07ab0",
  "./assets/cat-v2/parts/earTuftR.png": "c6c5292094eba521c047e81c723f319f94f110434a31f072c48bafe7d4e0d681",
  "./assets/cat-v2/parts/blushL.png": "34f70917dbc6fb407c2ede2e664df741e7ffe5df6d93d64a02a5a4b700300968",
  "./assets/cat-v2/parts/blushR.png": "c35f020a136ac300898efcfd81c68aef34c41fc3707b93cf31d212381455ebb2",
  "./assets/cat-v2/parts/scleraL.png": "3e3dc990abfc36d75a4e64bbf33a1e7d6ee4a6fccaeb0788bf2f4f1d402c7340",
  "./assets/cat-v2/parts/irisL.png": "5f15fb0b940d6a4a030b3d9926caee6d55f8054fffbf2dab4df4812b3b0f0fe5",
  "./assets/cat-v2/parts/pupilL.png": "400f54a9f6bc27401a1bd0d58f9450357222b586b264c5c21c5204da3a8c36cc",
  "./assets/cat-v2/parts/glintL.png": "ebcbd28514b9efd7e3b265a127023c3ddc4a7a643f3ddefa677db467c9b47d83",
  "./assets/cat-v2/parts/reflectionL.png": "a0f5e7c0d0893c0aa227fc02dfde11c7dfc8aa43d00d3b50603f4a6ef25a630d",
  "./assets/cat-v2/parts/lowerLidL.png": "8bbd081e381b3795513a1d277b09cd79b129bf52203c84e67cef840ac8a28fa4",
  "./assets/cat-v2/parts/upperLidL.png": "f61810c774a737280e84c754cbf98e0a65044e84eb40291c934d56f7e159850a",
  "./assets/cat-v2/parts/closedL.png": "68fd74d0d984969d6c842be4eec204c01d1f5f847d2f2cc87d618a23366079ab",
  "./assets/cat-v2/parts/browL.png": "ecab611b8d7861e895dcdb474bf37a84dbd128aaf9f710503d17355b54b93b39",
  "./assets/cat-v2/parts/scleraR.png": "e2939ad0ea12a9da4e720534ecc52ac5d925254073c7946ed5b131c9479d5949",
  "./assets/cat-v2/parts/irisR.png": "caa3ee392d10afd02335e80ad1bd4f5db2c2e1e3f8507944a96e5a3f910f17da",
  "./assets/cat-v2/parts/pupilR.png": "191e09088ff26f320ba8a66615fc246921f1bfe84c67ce5f8376794f1dc817b4",
  "./assets/cat-v2/parts/glintR.png": "1149bd2ca1867d9698e8d10d60871622c7ad2ad88988a617bb0269feb7e0a864",
  "./assets/cat-v2/parts/reflectionR.png": "9e4b4b7edf1265e8add25830f71e2b54774f6b09993bb73de2bbf432160e5248",
  "./assets/cat-v2/parts/lowerLidR.png": "da90633a35c255180924d3f95b16aae1994d11505d891404532cecf112eb7b5a",
  "./assets/cat-v2/parts/upperLidR.png": "7b7693718584f5d70fb2e0b242f0bb9d8f30838e6e706f3abb01813579c2f882",
  "./assets/cat-v2/parts/closedR.png": "d243dfcbcf6b8c766ab553576941d31aaa2badd2987fb77f293f87185e730ab6",
  "./assets/cat-v2/parts/browR.png": "dc5c5b3899333c5bcc38e30bcc9fe797e035e2da553b7462766b584d639a9723",
  "./assets/cat-v2/parts/nose.png": "57d407732944c6d444c80c79ad62fc6325cf464ea6ebefca4002b527b7935aaf",
  "./assets/cat-v2/parts/mouthClosed.png": "a6a9abfcf1ed533802ed4b4f654fb97d937f1b4b6a5c62c44e5bbbafe38611a0",
  "./assets/cat-v2/parts/mouthOpen.png": "017a721b42beb39c6bead4e8d3d4c2722a183f90ad2181f2414c19cf6efc54de",
  "./assets/cat-v2/parts/tongue.png": "e1d4a904d250ab16ff91cad683c26259bc4fbc3b1bb77f2ec17e57e43d881954",
  "./assets/cat-v2/parts/whiskersL.png": "b42cef5262c6f8300a3e37dd739d0f1c381d41b27d758b42ff65f3d8ffd1e717",
  "./assets/cat-v2/parts/whiskersR.png": "8bf2aef3b37e610c8a917bdff3369b079822469cb6cdd51676a2c51383041ef5",
  "./assets/cat-v2/parts/costumeHead.png": "5609ed1f49e287d3dafa0837383d84d601b684374802e426e9b7c1a9f9fbf096",
  "./icons/apple-touch-icon.png": "5118528fde7551d79f3b3fecb03c2bb0daa52b94262d7ac208e800452d3e49d4",
  "./icons/icon-192.png": "96bd058924a0b571f1a3ed406382ec28cd091a08783000287d96f13418234468",
  "./icons/icon-512.png": "6aa9b2c5b57729efb9cad169e82fe808b0f6032549e2f1395e167505d9f07909",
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
  const checks = [...urls.keys()].filter(url => !navigation || !(
    url.startsWith(root + 'assets/cat-v2/') || url.startsWith(root + 'assets/cat/')
  ))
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
