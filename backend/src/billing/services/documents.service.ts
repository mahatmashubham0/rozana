import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { chromiumPath } from '../../config';
import { chromium } from 'playwright-core';
import type { Statement } from './ledger.service';
import type { DocumentDto } from '../dto';
const escape = (v: unknown) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
@Injectable()
export class DocumentsService {
  async build(s: Statement, d: DocumentDto) {
    const rows: string[][] = [];
    let title: string, footer: string;
    if (d.type === 'invoice') {
      const i = s.invoices.find((x) => x.id === d.id);
      if (!i) throw new NotFoundException();
      title = 'Invoice ' + i.number + ' · ' + i.start + ' – ' + i.end;
      rows.push(
        ['Date', 'Description', 'Qty', 'Rate', 'Amount'],
        ...i.lines.map((x) => [
          x.date,
          x.description,
          x.quantity,
          x.rate,
          x.amount,
        ]),
      );
      footer =
        'Total ' +
        i.amount +
        ' · Applied ' +
        i.applied +
        ' · Due ' +
        i.due +
        ' by ' +
        i.dueDate;
    } else if (d.type === 'receipt') {
      const p = s.payments.find((x) => x.id === d.id);
      if (!p) throw new NotFoundException();
      title = 'Receipt ' + p.id;
      rows.push(
        ['Date', 'Method', 'Reference', 'Received'],
        [p.date, p.method, p.reference || '—', p.amount],
      );
      footer = 'Received ' + p.amount + ' · ' + (p.notes ?? '');
    } else {
      title =
        'Account statement · ' +
        (s.from ?? 'Opening') +
        ' – ' +
        (s.to ?? s.today);
      rows.push(
        ['Date', 'Description', 'Change', 'Balance'],
        ['', 'Carried forward', '', s.carry],
        ...s.entries.map((e) => [e.date, e.label, e.amount, e.balance]),
      );
      footer =
        'Closing balance ' +
        s.balance +
        ' · Due ' +
        s.outstanding +
        ' · Credit ' +
        s.advance;
    }
    const browser = await chromium
      .launch({
        headless: true,
        ...(chromiumPath ? { executablePath: chromiumPath } : { channel: 'chrome' }),
      })
      .catch(() => {
        throw new ServiceUnavailableException(
          'Install Chrome to generate documents.',
        );
      });
    try {
      const page = await browser.newPage({ javaScriptEnabled: false });
      await page.setContent(
        '<!DOCTYPE html><meta charset=utf-8><style>body{font:14px sans-serif;color:#153e39}h1,b{color:#00796b}td{padding:10px;border-bottom:1px solid #cee3df;overflow-wrap:anywhere}tr{break-inside:avoid}tr:first-child{background:#00796b;color:white}table{border-collapse:collapse;width:100%;margin:28px 0}</style><h1>' +
          escape(s.businessName) +
          '</h1><h3>' +
          escape(title) +
          '</h3>' +
          escape(s.name || s.customerId) +
          ' · ' +
          escape(s.currency) +
          '<table>' +
          rows
            .map(
              (r) =>
                '<tr>' +
                r.map((x) => '<td>' + escape(x) + '</td>').join('') +
                '</tr>',
            )
            .join('') +
          '</table><b>' +
          escape(footer) +
          '</b>',
      );
      return await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: 50, bottom: 50, left: 42, right: 42 },
      });
    } finally {
      await browser.close();
    }
  }
}
