// jsdom has no fetch, Request or Response, which RTK Query needs. Borrow Node's.
import jsdom from "jest-environment-jsdom";

const Base = jsdom.default ?? jsdom;

export default class Environment extends Base {
  constructor(config, context) {
    super(config, context);
    Object.assign(this.global, { fetch, Request, Response, Headers, AbortController, AbortSignal });
  }
}
