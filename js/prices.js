/* Прайс-листы для офлайн-расчёта. Правьте здесь или во вкладке «Цены» (правки попадают в экспорт сценария).
   AWS — us-east-1, on-demand, USD. Yandex Cloud — рубли с НДС, в расчёте делятся на курс fxRub.
   On-prem — выводится в core.js из параметров железа (раздел onprem).
   Ступенчатая цена: «0.09@10TB; 0.085@50TB; 0.05» — $ за ГБ до накопленного объёма, последняя ступень без предела.
   chk — значения, не подтверждённые официальным прайсом на дату сбора: проверьте перед реальным расчётом. */
(function (root) {
  var P = {
    date: '2026-12-12',
    fxRub: 82.7937,                                   // ЦБ РФ на 12.12.2026
    items: [
      /* Вычисления. AWS: m7i.xlarge $0.2016/ч (4 vCPU, 16 ГБ) разложен в пропорции RDS m7g/r7g: память 41,8% цены. */
      { k: 'vcpuH', g: 'compute', u: 'vcpuH', aws: 0.0293, yc: 1.24 },
      { k: 'ramGBh', g: 'compute', u: 'gbH', aws: 0.00527, yc: 0.33 },
      /* Managed PostgreSQL. AWS: db.m7g.xlarge $0.337/ч и db.r7g.xlarge $0.478/ч → vCPU и ГБ памяти. */
      { k: 'dbVcpuH', g: 'db', u: 'vcpuH', aws: 0.049, yc: 1.8792 },
      { k: 'dbRamGBh', g: 'db', u: 'gbH', aws: 0.00881, yc: 0.5072 },
      { k: 'dbStorageGBm', g: 'db', u: 'gbM', aws: 0.115, yc: 15.696, chk: ['aws'] },
      { k: 'backupGBm', g: 'db', u: 'gbM', aws: 0.095, yc: 2.21, chk: ['aws'] },
      { k: 'backupFreePct', g: 'db', u: 'pctDb', aws: 100, yc: 100, q: true, chk: ['aws'] },
      /* Кэш. AWS: cache.r7g.large $0.219/ч за 13,07 ГБ. YC Valkey: 1,74 ₽ vCPU + 0,46 ₽ ГБ, хост 1 vCPU : 4 ГБ. */
      { k: 'cacheGBh', g: 'cache', u: 'gbH', aws: 0.01676, yc: 0.895 },
      /* Kafka. AWS MSK kafka.m7g.large. YC: брокер 2 vCPU / 8 ГБ = 2 × 1,74 + 8 × 0,46. */
      { k: 'kafkaBrokerH', g: 'kafka', u: 'brokerH', aws: 0.204, yc: 7.16 },
      { k: 'kafkaStorageGBm', g: 'kafka', u: 'gbM', aws: 0.10, yc: 15.696 },
      /* Объектное хранилище. */
      { k: 'objGBm', g: 'obj', u: 'gbM', tier: true, aws: '0.023@50TB; 0.022@500TB; 0.021', yc: '2.376', chk: ['aws'] },
      { k: 'putPer1k', g: 'obj', u: 'per1k', aws: 0.005, yc: 0.57 },
      { k: 'getPer1k', g: 'obj', u: 'per1k', aws: 0.0004, yc: 0.046 },
      /* Трафик. */
      { k: 'egressGB', g: 'net', u: 'gb', tier: true, aws: '0.09@10TB; 0.085@50TB; 0.07@150TB; 0.05', yc: '1.42' },
      { k: 'egressFreeGB', g: 'net', u: 'gbQ', aws: 100, yc: 100, q: true },
      { k: 'cdnGB', g: 'net', u: 'gb', tier: true, aws: '0.085@10TB; 0.08@50TB; 0.06@150TB; 0.04@500TB; 0.03@1PB; 0.025@5PB; 0.02', yc: '1.05', chk: ['aws'] },
      { k: 'cdnFreeGB', g: 'net', u: 'gbQ', aws: 1000, yc: 0, q: true, chk: ['aws'] },
      { k: 'cdnReqPer10k', g: 'net', u: 'per10k', aws: 0.01, yc: 0.1 },
      { k: 'originGB', g: 'net', u: 'gb', aws: 0, yc: 0, chk: ['yc'] },
      /* Балансировщик. AWS ALB: $0.0225/ч + $0.008 за LCU-ч (1 LCU = 1 ГБ/ч). YC: 2 ресурсные единицы × 2,63 ₽/ч; единица ≈ 22 МБ/с. */
      { k: 'lbMonth', g: 'net', u: 'month', aws: 16.43, yc: 3840, chk: ['yc'] },
      { k: 'lbGB', g: 'net', u: 'gb', aws: 0.008, yc: 0.0332, chk: ['yc'] },
      { k: 'interRegionGB', g: 'net', u: 'gb', aws: 0.02, yc: null, chk: ['aws'] },
      { k: 'transitMbpsM', g: 'net', u: 'mbpsM', aws: null, yc: null },
      /* GPU, $ за GPU в час. AWS: g4dn.xlarge (T4), g6.xlarge (L4), g5.xlarge (A10G), p4d.24xlarge ÷ 8 (A100 40 ГБ), p5.48xlarge ÷ 8 (H100). */
      { k: 'gpuH.T4', g: 'gpu', u: 'gpuH', aws: 0.526, yc: 70, chk: ['aws'] },
      { k: 'gpuH.L4', g: 'gpu', u: 'gpuH', aws: 0.805, yc: null },
      { k: 'gpuH.A10G', g: 'gpu', u: 'gpuH', aws: 1.006, yc: null },
      { k: 'gpuH.V100', g: 'gpu', u: 'gpuH', aws: null, yc: 261 },
      { k: 'gpuH.A100-40', g: 'gpu', u: 'gpuH', aws: 2.745, yc: null },
      { k: 'gpuH.A100-80', g: 'gpu', u: 'gpuH', aws: null, yc: 408 },
      { k: 'gpuH.H100', g: 'gpu', u: 'gpuH', aws: 6.88, yc: null }
    ],
    /* Характеристики GPU. tps — выход, токенов/с на GPU для модели 8B fp16 при пакетной обработке;
       streams — потоков речи в реальном времени на GPU. Ориентиры: замерьте на своей модели. */
    gpus: {
      'T4': { mem: 16, tps: 250, streams: 10, watt: 70 },
      'L4': { mem: 24, tps: 700, streams: 20, watt: 72 },
      'A10G': { mem: 24, tps: 800, streams: 25, watt: 150 },
      'V100': { mem: 32, tps: 900, streams: 25, watt: 300 },
      'A100-40': { mem: 40, tps: 2200, streams: 50, watt: 400 },
      'A100-80': { mem: 80, tps: 2500, streams: 60, watt: 400 },
      'H100': { mem: 80, tps: 5000, streams: 100, watt: 700 }
    },
    /* On-prem: оценки по сайтам продавцов и обзорам, нужны котировки поставщика. */
    onprem: {
      serverUSD: 35000, serverVcpu: 128, serverRamGB: 512,   // 2 сокета, 64 ядра, 512 ГБ
      amortMonths: 60, coloMonth: 200, opsPct: 25,           // стойка ≈ 1 кВт × $160–235; эксплуатация — люди и лицензии
      nvmeTB: 120, hddTB: 25, objCopies: 3,                  // $ за ТБ; HDD с долей шасси; копий в объектном хранилище
      kwh: 0.10, pue: 1.4, gpuHostPct: 30,                   // электричество для GPU; доля сервера-носителя к цене карты
      transitMbps: 0.5, cdnGB: 0.01,                         // канал $ за Мбит/с·мес (пик); внешний CDN $ за ГБ
      'gpu.T4': 1000, 'gpu.L4': 3000, 'gpu.A10G': 3500, 'gpu.V100': 2000,
      'gpu.A100-40': 7000, 'gpu.A100-80': 12000, 'gpu.H100': 30000
    },
    sources: [
      'AWS Price List API: pricing.us-east-1.amazonaws.com/offers/v1.0/aws/<Service>/current/us-east-1/index.json',
      'AWS EC2, RDS, ElastiCache, GPU: instances.vantage.sh',
      'AWS GPU price cut 06.2025: aws.amazon.com/about-aws/whats-new/2025/06/pricing-usage-model-ec2-instances-nvidia-gpus',
      'Yandex Cloud: docs.yandex.cloud/int/en/<service>/pricing (USD × 122 = ₽ с НДС), yandex.cloud/ru/docs',
      'Курс: cbr.ru/scripts/XML_daily.asp',
      'GPU: jarvislabs.ai/blog/l4-gpu-price, jarvislabs.ai/blog/a100-price, intuitionlabs.ai/articles/data-center-gpu-prices',
      'Colocation: CBRE H1 2026 via amcompute.com/managedgpus/colocation-pricing; NVMe: goinfo.com.br/pages/enterprise-ssd-price-guide-2026'
    ]
  };
  if (typeof module === 'object' && module.exports) module.exports = P;
  else root.SD_PRICES = P;
}(typeof self !== 'undefined' ? self : this));
