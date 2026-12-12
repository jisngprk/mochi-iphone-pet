const messages = {
  more: ['More', 'その他'],
  playArea: ['Play area', '遊び場'],
  feed: ['Feed', 'ごはん'],
  stroke: ['Pet', 'なでる'],
  play: ['Play', '遊ぶ'],
  nap: ['Nap', 'お昼寝'],
  wake: ['Wake', '起こす'],
  wait: ['Next meal in {m} min.', '次のごはんまであと{m}分。'],
  available: ['A free meal is ready.', '無料のごはんをあげられます。'],
  hint: ['Try petting my head.', '頭をなでてみて。'],
  hold: ['Hold, then drag.', '長押しして動かしてね。'],
  flick: ['Flick the ball.', 'ボールをはじいてね。'],
  flickToy: ['Flick the toy.', 'おもちゃをはじいてね。'],
  toss: ['Toss {toy}', '{toy}を投げる'],
  tossed: ['Here I go!', 'いくよ！'],
  playing: ['Got it!', 'つかまえた！'],
  played: ['That was fun!', '楽しかった！'],
  fed: ['Yum!', 'おいしい！'],
  petted: ['Purrr…', 'ゴロゴロ…'],
  awake: ['I’m up!', 'おはよう！'],
  rested: ['All rested.', 'ぐっすり眠れたよ。'],
  sleeping: ['Napping · {n}s', 'お昼寝中・あと{n}秒'],
  back: ['Back', '戻る'],
  save: ['Save', '保存'],
  saved: ['Name saved.', '名前を保存しました。'],
  name: ['Name', '名前'],
  personality: ['Personality', '性格'],
  language: ['Language', '言語'],
  motion: ['Reduce motion', '動きを減らす'],
  controls: ['How to play', '遊び方'],
  move: ['Move your cat', 'ねこを移動'],
  how: ['Tap or stroke your cat to pet it. Hold still for a moment, then drag left or right to move.', 'タップするか、頭をなでてね。長押ししてから左右に動かすと移動できます。'],
  howToy: ['Tap or flick the toy. Tap Play to throw it again. Tap Wake to end a nap early.', 'おもちゃをタップするか、はじいてね。「遊ぶ」でも投げられます。「起こす」でお昼寝を終えます。'],
  limits: ['Meals are free every 30 minutes. Petting adds affection once a minute, up to 12 times a day. A nap takes 8 seconds.', 'ごはんは30分ごとに無料です。なかよしが上がるのは1分に1回、1日12回まで。お昼寝は8秒です。'],
  leftSide: ['Left', '左'],
  center: ['Center', '中央'],
  rightSide: ['Right', '右'],
  shop: ['Shop', 'ショップ'],
  demo: ['Demo unlock · No charge', 'お試しで解放・請求なし'],
  costumes: ['Outfits', '衣装'],
  toys: ['Toys', 'おもちゃ'],
  traits: ['Traits', '性格'],
  use: ['Use', '使う'],
  using: ['In use', '使用中'],
  unlock: ['Demo unlock', 'お試しで解放'],
  unlocked: ['Unlocked. Export a backup to keep this demo item.', '解放しました。バックアップで持ちものを残せます。'],
  resetDemo: ['Reset demo items', 'お試しアイテムをリセット'],
  resetWarning: ['Remove all demo unlocks? Your care history stays.', 'お試しで解放したアイテムをすべて外しますか？お世話の記録は残ります。'],
  resetDone: ['Demo items reset.', 'お試しアイテムをリセットしました。'],
  backup: ['Backup', 'バックアップ'],
  backupNote: ['Export a plain JSON file with your pet’s name, care history and demo items. Keep it somewhere private.', '名前、お世話の記録、お試しアイテムを暗号化せずJSONに書き出します。安全な場所に保存してください。'],
  transfer: ['Safari and the Home Screen app can keep separate saves. Export here, then import the file in the other app.', 'Safariとホーム画面では記録が別になることがあります。ここで書き出し、もう一方でファイルを読み込んでください。'],
  download: ['Export JSON', 'JSONを書き出す'],
  share: ['Share', '共有'],
  shareFailed: ['Use Export JSON to save this file.', '「JSONを書き出す」で保存してください。'],
  import: ['Import backup', 'バックアップを読み込む'],
  replace: ['Replace this save?', '記録を置き換えますか？'],
  replaceNote: ['Export your current save above first. Restoring replaces it completely.', '先に今の記録を書き出せます。復元すると、今の記録はすべて置き換わります。'],
  restore: ['Replace', '置き換える'],
  restored: ['Backup restored.', '復元しました。'],
  invalid: ['Can’t read this backup. Your save is unchanged.', 'このバックアップを読み込めません。今の記録はそのままです。'],
  changed: ['Your save changed. Select the backup again.', '記録が更新されました。もう一度ファイルを選んでください。'],
  readOnly: ['Open in another tab. Read only · Retry', '別のタブで開いています。読み取り専用・再試行'],
  temporary: ['Changes won’t be saved. Export a backup.', '変更は保存されません。バックアップを作成してください。'],
  damaged: ['Can’t open this save. Keep the original and try again.', '記録を開けません。元の記録を保存して、もう一度お試しください。'],
  original: ['Download original save', '元の記録を保存'],
  startup: ['Connect to the internet to reopen Mochi.', 'インターネットに接続して、もう一度開いてください。'],
  retry: ['Try again', 'もう一度試す'],
  initialFailure: ['Mochi couldn’t create a save. Check device storage and try again.', '記録を作成できませんでした。端末の空き容量を確認して、もう一度お試しください。'],
  lastSaved: ['Only your last successful save is in this backup.', '最後に保存できた記録だけを書き出しました。'],
  offline: ['Offline & updates', 'オフラインと更新'],
  install: ['Add to Home Screen', 'ホーム画面に追加'],
  steps: ['In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown. Open Mochi from its icon once online and look for “Ready offline”.', 'Safariで「共有」から「ホーム画面に追加」を選びます。「Webアプリとして開く」があればオンにします。オンラインで一度アイコンから開き、「オフラインで遊べます」を確認してください。'],
  checking: ['Checking offline access…', 'オフラインの準備中…'],
  ready: ['Ready offline', 'オフラインで遊べます'],
  onlineOnly: ['Online only · Retry', 'オンラインのみ・再試行'],
  readyNote: ['Mochi is ready to open without a connection. Keep a backup in case your device clears site data.', '通信がなくても開けます。サイトのデータが消えたときのために、バックアップを残してね。'],
  offlineError: ['Go online and try again using a secure connection.', 'オンラインに戻り、安全な接続でやり直してください。'],
  update: ['Update ready', '更新できます'],
  updateNow: ['Update now', '今すぐ更新'],
  later: ['Later', 'あとで'],
  updating: ['Updating…', '更新中…'],
  closeOthers: ['Close the other Mochi tab first.', 'ほかのMochiのタブを閉じてください。'],
  diagnostics: ['Performance', '動作の計測'],
  measureHelp: ['Start, play, then return here to stop. Times are measured on this device only.', '開始してから遊び、ここに戻って停止してください。計測結果はこの端末だけで表示されます。'],
  measureStart: ['Start measuring', '計測開始'],
  measureStop: ['Stop measuring', '計測停止'],
  loadTime: ['First frame', '初回表示'],
  active: ['Active', '操作中'],
  idle: ['Idle', '待機中'],
  delay: ['Input to next frame', '入力から次の描画まで']
}

export function createCopy(shared, initialLang) {
  let lang = initialLang
  function t(key, vars = {}) {
    const line = messages[key]?.[lang === 'ja' ? 1 : 0]
    if (!line) return shared.t(key, vars, lang)
    return line.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
  }
  function apply(next) {
    lang = next
    document.documentElement.lang = lang
    for (const node of document.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text)
    for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', t(node.dataset.label))
  }
  // Use the same rounding as the integer gauges. Do not advertise a full
  // bonus when a stat was already close to its cap.
  function delta(d, includeScore = true) {
    if (!d) return ''
    const values = {}
    for (const key of ['hunger', 'health', 'affection', 'energy', 'points']) {
      if (!includeScore && key === 'points') continue
      if (d[key] && Math.round(d[key])) values[key] = Math.round(d[key])
    }
    return shared.delta(values, lang)
  }
  const label = item => shared.label(item, lang)
  return { t, apply, delta, label, get lang() { return lang } }
}
