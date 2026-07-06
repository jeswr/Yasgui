import store from "store";
export interface ItemWrapper<V = {}> {
  exp: number;
  val: V;
  namespace: string;
  time: number;
}

interface QuotaExceededError extends Error {
  quotaExceeded?: boolean;
}
//Expiration is specified in seconds (and defaults to days), so scanning at most once a minute is more than enough
const expiredKeysScanIntervalMs = 60 * 1000;
export default class Storage {
  private namespace: string;
  private lastExpiredKeysScan = 0;
  constructor(namespace: string) {
    this.namespace = namespace;
  }
  public set<V = {}>(key: string | undefined, val: any, expInSeconds: number, onQuotaExceeded: (e: any) => void) {
    if (!store.enabled) return; //this is probably in private mode. Don't run, as we might get Js errors
    this.removeExpiredKeysThrottled();
    if (key && val !== undefined) {
      //try to store string for dom objects (e.g. XML result). Otherwise, we might get a circular reference error when stringifying this
      if (val.documentElement) val = new XMLSerializer().serializeToString(val.documentElement);
      try {
        store.set(key, <ItemWrapper<V>>{
          namespace: this.namespace,
          val: val,
          exp: expInSeconds,
          time: new Date().getTime() / 1000,
        });
      } catch (e) {
        if (e instanceof Error) {
          const quotaExceededError = e as QuotaExceededError;
          quotaExceededError.quotaExceeded = isQuotaExceeded(e);
          if (quotaExceededError.quotaExceeded && onQuotaExceeded) {
            onQuotaExceeded(e);
          } else {
            throw quotaExceededError;
          }
        }
        throw e;
      }
    }
  }
  remove(key: string) {
    if (!store.enabled) return; //this is probably in private mode. Don't run, as we might get Js errors
    if (key) store.remove(key);
  }
  removeExpiredKeys() {
    if (!store.enabled) return;
    this.lastExpiredKeysScan = new Date().getTime();
    store.each((value: ItemWrapper, key: string) => {
      if (value && value.exp && new Date().getTime() / 1000 - value.time > value.exp) {
        this.remove(key);
      }
    });
  }
  /**
   * Scanning the whole store deserializes every persisted value (including large query results),
   * which is too expensive to repeat for every get/set. Rescan at most once a minute instead.
   */
  private removeExpiredKeysThrottled() {
    if (new Date().getTime() - this.lastExpiredKeysScan < expiredKeysScanIntervalMs) return;
    this.removeExpiredKeys();
  }
  removeAll() {
    if (!store.enabled) return; //this is probably in private mode. Don't run, as we might get Js errors
  }
  removeNamespace() {
    store.each((value: ItemWrapper<any>, key: string) => {
      if (value.namespace && value.namespace === this.namespace) this.remove(key);
    });
  }
  get<V>(key?: string): V | undefined {
    if (!store.enabled) return; //this is probably in private mode. Don't run, as we might get Js errors
    if (!key) return;
    this.removeExpiredKeysThrottled();
    if (key) {
      var info: ItemWrapper<V> = store.get(key);
      if (!info) {
        return;
      }
      //the throttled scan may not have removed this key yet, so check its expiration explicitly
      if (info.exp && new Date().getTime() / 1000 - info.time > info.exp) {
        this.remove(key);
        return;
      }
      return info.val;
    } else {
      return;
    }
  }
}
function isQuotaExceeded(e: any) {
  var quotaExceeded = false;
  if (e) {
    if (e.code) {
      switch (e.code) {
        case 22:
          quotaExceeded = true;
          break;
        case 1014:
          // Firefox
          if (e.name === "NS_ERROR_DOM_QUOTA_REACHED") {
            quotaExceeded = true;
          }
          break;
      }
    } else if (e.number === -2147024882) {
      // Internet Explorer 8
      quotaExceeded = true;
    }
  }
  return quotaExceeded;
}
