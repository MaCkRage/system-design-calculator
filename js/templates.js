/* Шаблоны задач: типовые вводные классических задач, не данные конкретной компании.
   Формат — сценарий (как при экспорте); тексты строк заданы на двух языках: { ru, en }. */
(function (root) {
  var T = [
    {
      id: 'shortener',
      name: { ru: 'Сокращатель ссылок', en: 'URL shortener' },
      desc: { ru: '100 : 1 чтение к записи, кэш редиректов, аналитика кликов в Kafka, хранение 5 лет.', en: '100 : 1 reads to writes, redirect cache, click analytics in Kafka, 5-year retention.' },
      sc: {
        modules: { cache: true, queue: true },
        v: { 'load.mode': 'rps', 'load.rpsAvg': 4000, 'load.peakFactor': 3, 'growth.pct': 5, 'growth.horizon': 24, 'data.retention': 60, 'cpu.ms': 2, 'cache.hitPct': 90, 'rel.sla': 99.95, 'rel.zones': 3, 'q.perWrite': 0, 'q.perRead': 1, 'q.eventBytes': 200, 'q.retentionDays': 3 },
        flows: [
          { name: { ru: 'Создать ссылку', en: 'Create link' }, share: 1, write: 100, rec: 500,
            reqJson: '{"long_url":"https://example.com/catalog/item/48213?utm_source=newsletter&utm_campaign=dec","custom_alias":null,"expires_at":"2027-12-31T00:00:00Z"}',
            respJson: '{"short_url":"https://sho.rt/aZ3kQ9x","expires_at":"2027-12-31T00:00:00Z"}' },
          { name: { ru: 'Редирект', en: 'Redirect' }, share: 99, write: 0, req: 100, resp: 300 }
        ]
      }
    },
    {
      id: 'chat',
      name: { ru: 'Мессенджер', en: 'Chat' },
      desc: { ru: '10 млн DAU, WebSocket-соединения, история сообщений, вложения через CDN, доставка через Kafka.', en: '10M DAU, WebSocket connections, message history, attachments via CDN, delivery via Kafka.' },
      sc: {
        modules: { cache: true, queue: true, files: true },
        v: { 'load.mode': 'users', 'load.dau': 10000000, 'load.actions': 60, 'load.peakFactor': 3, 'growth.pct': 3, 'growth.horizon': 24, 'cpu.ms': 5, 'cpu.conns': 3000000, 'cpu.connsPerInst': 50000, 'rel.sla': 99.95, 'rel.zones': 3, 'rel.dbReplicas': 2, 'cache.hitPct': 70, 'q.perWrite': 1, 'q.groups': 3, 'q.retentionDays': 3, 'files.perDay': 5000000, 'files.downloads': 3, 'files.cdnHitPct': 90, 'files.uplinkMbps': 10 },
        flows: [
          { name: { ru: 'Отправить сообщение', en: 'Send message' }, share: 30, write: 100, rec: 300,
            reqJson: '{"chat_id":"c_8f2a91","client_msg_id":"m_77c1e0","text":"Привет! Созвонимся в 15:00?","attachments":[]}',
            respJson: '{"msg_id":"0193d3c2-7f4b-7a1e","ts":"2026-12-12T10:15:00Z"}' },
          { name: { ru: 'История чата', en: 'Chat history' }, share: 50, write: 0, req: 150, resp: 8000 },
          { name: { ru: 'Статус прочтения', en: 'Read receipt' }, share: 20, write: 100, req: 120, resp: 80, rec: 60 }
        ],
        fileTypes: [
          { name: { ru: 'Фото', en: 'Photos' }, ext: 'jpg, png, heic, webp', share: 80, avgMB: 0.4, maxMB: 20, deriv: 25 },
          { name: { ru: 'Видео', en: 'Video' }, ext: 'mp4, mov', share: 15, avgMB: 8, maxMB: 100, deriv: 50 },
          { name: { ru: 'Документы', en: 'Documents' }, ext: 'pdf, docx, xlsx', share: 5, avgMB: 1, maxMB: 100, deriv: 0 }
        ]
      }
    },
    {
      id: 'payments',
      name: { ru: 'Платёжный шлюз', en: 'Payment gateway' },
      desc: { ru: 'Пики ×5, двойная запись в журнал проводок, 99,99%, три зоны, тёплый резервный регион.', en: '×5 peaks, double-entry ledger, 99.99%, three zones, warm standby region.' },
      sc: {
        modules: { cache: true, queue: true },
        v: { 'load.mode': 'rps', 'load.rpsAvg': 300, 'load.rpsPeak': 1500, 'growth.pct': 4, 'growth.horizon': 24, 'data.indexPct': 50, 'rel.sla': 99.99, 'rel.zones': 3, 'rel.dbReplicas': 2, 'rel.backupDays': 35, 'rel.dr': 'warm', 'cache.hitPct': 50, 'q.perWrite': 2, 'q.groups': 3, 'q.retentionDays': 7 },
        flows: [
          { name: { ru: 'Создать платёж', en: 'Create payment' }, share: 35, write: 100, recs: 3, cpu: 15,
            reqJson: '{"merchant_id":"m_1024","order_id":"ORD-2026-000123","amount":{"value":"1500.00","currency":"USD"},"payment_method":{"type":"card","token":"tok_4f9a"},"idempotency_key":"6f1c2e7a-0b5d-4c1e-9d2a-3f8e1b7c9a10","return_url":"https://shop.example.com/return"}',
            respJson: '{"payment_id":"pay_9d1c47","status":"pending","confirmation_url":"https://pay.example.com/c/pay_9d1c47","created_at":"2026-12-12T10:15:00Z"}' },
          { name: { ru: 'Статус платежа', en: 'Payment status' }, share: 50, write: 0, req: 200, resp: 500, cpu: 5 },
          { name: { ru: 'Колбэк банка', en: 'Bank callback' }, share: 15, write: 100, req: 900, resp: 100, recs: 2, cpu: 10 }
        ]
      }
    },
    {
      id: 'files',
      name: { ru: 'Хранилище файлов', en: 'File storage' },
      desc: { ru: 'Загрузка по presigned URL, превью и транскодирование, раздача через CDN, файлы до 4 ГБ.', en: 'Presigned URL uploads, previews and transcoding, CDN delivery, files up to 4 GB.' },
      sc: {
        modules: { cache: true, files: true },
        v: { 'load.mode': 'users', 'load.dau': 2000000, 'load.actions': 30, 'growth.pct': 5, 'growth.horizon': 24, 'rel.zones': 3, 'files.perDay': 4000000, 'files.downloads': 5, 'files.cdnHitPct': 85, 'files.uplinkMbps': 10 },
        flows: [
          { name: { ru: 'Список и метаданные', en: 'List and metadata' }, share: 80, write: 0, req: 200, resp: 4000 },
          { name: { ru: 'Начать загрузку', en: 'Start upload' }, share: 15, write: 100, rec: 600,
            reqJson: '{"filename":"IMG_2048.HEIC","size":3145728,"mime":"image/heic","sha256":"9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"}',
            respJson: '{"file_id":"f_5e7a19","upload_url":"https://bucket.s3.amazonaws.com/f_5e7a19?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=900&X-Amz-Signature=3b1f","expires_in":900}' },
          { name: { ru: 'Поделиться ссылкой', en: 'Share link' }, share: 5, write: 100, req: 300, resp: 200 }
        ],
        fileTypes: [
          { name: { ru: 'Фото', en: 'Photos' }, ext: 'jpg, png, heic, webp', share: 80, avgMB: 3, maxMB: 50, deriv: 15 },
          { name: { ru: 'Видео', en: 'Video' }, ext: 'mp4, mov', share: 15, avgMB: 60, maxMB: 4000, deriv: 60 },
          { name: { ru: 'Документы', en: 'Documents' }, ext: 'pdf, docx', share: 5, avgMB: 1, maxMB: 100, deriv: 5 }
        ]
      }
    },
    {
      id: 'voicebot',
      name: { ru: 'Голосовой бот: речь ↔ текст + LLM', en: 'Voice bot: speech ↔ text + LLM' },
      desc: { ru: '100 тыс. звонков в сутки по 3 мин: распознавание (STT), LLM-диалог, синтез (TTS), запись звонков.', en: '100k calls a day, 3 min each: speech recognition (STT), LLM dialogue, synthesis (TTS), call recording.' },
      sc: {
        modules: { queue: true, streams: true, gpu: true },
        v: { 'load.mode': 'rps', 'load.rpsAvg': 40, 'load.peakFactor': 3, 'growth.pct': 5, 'growth.horizon': 12, 'streams.retention': 12, 'q.perWrite': 1, 'q.groups': 2 },
        flows: [
          { name: { ru: 'Реплика диалога', en: 'Dialogue turn' }, share: 70, write: 100, req: 600, resp: 300, rec: 900 },
          { name: { ru: 'Запрос в CRM', en: 'CRM lookup' }, share: 30, write: 0, req: 300, resp: 2000 }
        ],
        streams: [
          { name: { ru: 'Звонки (SIP/RTP)', en: 'Calls (SIP/RTP)' }, perDay: 100000, minutes: 3, inKbps: 64, outKbps: 64, recPct: 100, storeKbps: 16, vcpu: 0.05 }
        ],
        gpu: [
          { name: { ru: 'STT: распознавание', en: 'STT: recognition' }, kind: 'stream', gpu: 'L4', conc: 625, minRep: 2 },
          { name: { ru: 'LLM: диалог', en: 'LLM: dialogue' }, kind: 'llm', gpu: 'L4', rps: 35, inTok: 1500, outTok: 80, paramsB: 8, prec: 'int8', minRep: 2 },
          { name: { ru: 'TTS: синтез', en: 'TTS: synthesis' }, kind: 'stream', gpu: 'L4', conc: 313, perGpu: 30, minRep: 2 }
        ]
      }
    },
    {
      id: 'video',
      name: { ru: 'Видеотрансляции', en: 'Live video streaming' },
      desc: { ru: 'Приём потоков стримеров, транскодирование на GPU, раздача HLS через CDN, записи 2 мес.', en: 'Streamer ingest, GPU transcoding, HLS delivery via CDN, recordings kept 2 months.' },
      sc: {
        modules: { cache: true, queue: true, streams: true, gpu: true },
        v: { 'load.mode': 'rps', 'load.rpsAvg': 3000, 'load.peakFactor': 3, 'growth.pct': 4, 'growth.horizon': 24, 'rel.sla': 99.95, 'rel.zones': 3, 'streams.retention': 2, 'q.perWrite': 1, 'q.groups': 2, 'q.retentionDays': 1 },
        flows: [
          { name: { ru: 'Чат трансляции', en: 'Stream chat' }, share: 60, write: 100, req: 250, resp: 100, rec: 200 },
          { name: { ru: 'Каталог и профили', en: 'Catalog and profiles' }, share: 40, write: 0, req: 200, resp: 6000 }
        ],
        streams: [
          { name: { ru: 'Стримеры → приём (SRT)', en: 'Streamers → ingest (SRT)' }, perDay: 1000, minutes: 120, inKbps: 6000, outKbps: 0, recPct: 100, storeKbps: 9000 },
          { name: { ru: 'Зрители (HLS через CDN)', en: 'Viewers (HLS via CDN)' }, perDay: 100000, minutes: 40, inKbps: 0, outKbps: 3500, cdn: true }
        ],
        gpu: [
          { name: { ru: 'Транскодирование (NVENC)', en: 'Transcoding (NVENC)' }, kind: 'stream', gpu: 'L4', conc: 250, perGpu: 8, minRep: 2 }
        ]
      }
    }
  ];
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.SD_TEMPLATES = T;
}(typeof self !== 'undefined' ? self : this));
