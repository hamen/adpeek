// Runs ext/main.js in a VM with the few browser globals it touches before DOMContentLoaded.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../ext/main.js', import.meta.url), 'utf8');

// now: local date string used as "today" (or clock.now, to change it later);
// respond(payload) returns the RPC response object; document: extra fake DOM methods.
export function loadMain({ now, respond, document, clock = { now } } = {}) {
  const sent = [];
  class FakeXHR {
    open(_method, url) {
      this.url = url;
    }
    setRequestHeader() {}
    send(body) {
      sent.push({ url: this.url, body });
      if (!this.onload) return;
      const payload = JSON.parse(decodeURIComponent(body.slice('f.req='.length)));
      this.status = 200;
      this.responseText = JSON.stringify(respond(payload));
      this.onload();
    }
  }
  class FakeDate extends Date {
    constructor(...args) {
      super(...(args.length || !clock.now ? args : [clock.now]));
    }
    static now() {
      return new FakeDate().getTime();
    }
  }
  const context = {
    console: { debug() {}, warn() {}, error() {} },
    XMLHttpRequest: FakeXHR,
    Date: FakeDate,
    URL,
    Intl,
    localStorage: { getItem: () => null, setItem() {} },
    location: { href: 'https://admob.google.com/v2/home', pathname: '/v2/home', hash: '' },
    document: { readyState: 'loading', addEventListener() {}, ...document },
    addEventListener() {},
  };
  context.window = context;
  vm.runInNewContext(code, context);

  // Act as the page: the extension copies its request template from this call.
  const pageCall = (body) => {
    const x = new FakeXHR();
    x.open('POST', 'https://admob.google.com/v2/reporting/_/rpc/AnjiReportingService/GetReportData');
    x.send(body);
  };
  return { adpeek: context.__adpeek, sent, pageCall };
}
