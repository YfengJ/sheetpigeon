// Fictional files as an organizer might have received them before using
// SheetPigeon. Both sites use the same two asset codes. No generated row tags.
import { pack } from '../src/core/archive.ts'
import { local } from '../src/core/common.ts'
import { tables } from '../src/core/write.ts'

export function existingCopies(lang) {
  const t = local(lang)
  const sheet = t('Returns', '设备归还')
  const north = t('North', '北园')
  const south = t('South', '南园')
  const site = t('Campus', '园区')
  const code = t('Asset code', '资产号')
  const item = t('Device', '设备')
  const amount = t('Returned', '归还件数')
  const date = t('Checked on', '核对日期')
  const note = t('Notes', '备注')
  const projector = t('Projector', '投影仪')
  const mic = t('Microphone', '麦克风')
  const title = t('Equipment returns', '设备归还登记')
  const master = tables([
    {
      name: sheet,
      title,
      subtitle: t(
        'Asset codes repeat across campuses. Match on both fields.',
        '不同园区使用相同的资产号，请按园区和资产号一起匹配。',
      ),
      cols: [
        { name: site },
        { name: code, text: true },
        { name: item },
        { name: amount, edit: 'count' },
        { name: date, date: true, edit: 'date' },
        { name: note, edit: 'text' },
        { name: t('Internal cost', '内部成本') },
      ],
      data: [north, south].flatMap((campus) => [
        [campus, '001', projector, null, null, null, 3600],
        [campus, '002', mic, null, null, null, 240],
      ]),
    },
  ])
  const plan = {
    sheet,
    header: 5,
    end: 9,
    mode: 'plain',
    group: site,
    keys: [site, code],
    show: [item],
    edit: [
      { name: amount, rule: 'count', required: true },
      { name: date, rule: 'date', required: true },
      { name: note, rule: 'text' },
    ],
  }
  const workbook = tables([
    {
      name: north,
      title: north,
      cols: [code, date, site, note, amount, item].map((name) => ({ name })),
      data: [
        ['002', '2026-06-12', north, null, 0, mic],
        ['001', '2026-06-12', north, null, 2, projector],
      ],
    },
  ])
  const fields = [site, code, item, amount, date, note]
  const fromSouth = Buffer.from(
    '\ufeff' +
      [
        fields,
        [
          south,
          '001',
          projector,
          '1',
          '2026-06-13',
          t(
            'Case, cable, remote, adapter, strap, manual, lens cap',
            '箱子,电缆,遥控器,转接头,背带,手册,镜头盖',
          ),
        ],
        [south, '002', mic, '1', '', ''],
      ]
        .map((r) => r.join('\t'))
        .join('\r\n') +
      '\r\n',
    'utf16le',
  )
  const late =
    '\ufeffsep=;\r\n' +
    fields.join(';') +
    '\r\n' +
    [south, '002', mic, '', '2026-06-14', ''].join(';') +
    '\r\n'
  return pack({
    'master.xlsx': master,
    'sheetpigeon.json': JSON.stringify(plan, null, 2) + '\n',
    'replies/north.xlsx': workbook,
    'replies/south.csv': fromSouth,
    'late.csv': late,
    'README.txt':
      t(
        'Fictional data. Open master.xlsx, load sheetpigeon.json and add just the two files in replies. Look for the missing date for South / 002. Add late.csv to finish. Verify E6:E9 = 2, 0, 1, 1 and F9 = 2026-06-14. Open the original CSV files directly in SheetPigeon to keep the leading zeros.',
        '数据均为虚构。打开 master.xlsx，载入配置 sheetpigeon.json，先加入 replies 里的两份文件。检查南园 002 缺少的核对日期。最后加入 late.csv，核对 E6 到 E9 依次为 2、0、1、1，F9 为 2026-06-14。请把原始 CSV 直接交给收表鸽处理，以保留资产号前导零。',
      ) + '\nhttps://github.com/YfengJ/sheetpigeon/blob/main/examples/copies.md\n',
  })
}
