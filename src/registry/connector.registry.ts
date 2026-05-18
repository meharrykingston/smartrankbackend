import type { BaseConnector } from '../connectors/base.connector.js'
import GoogleAdsConnector from '../connectors/google/ads.connector.js'
import MetaAdsConnector from '../connectors/meta/ads.connector.js'
import ShopifyConnector from '../connectors/ecommerce/shopify.connector.js'
import GmailConnector from '../connectors/google/gmail.connector.js'
import SheetsConnector from '../connectors/google/sheets.connector.js'
import RdsmmConnector from '../connectors/custom/rdsmm.connector.js'

class ConnectorRegistry {
  private readonly connectors: Record<string, BaseConnector>

  constructor() {
    this.connectors = {
      google_ads: new GoogleAdsConnector(),
      meta_ads: new MetaAdsConnector(),
      shopify: new ShopifyConnector(),
      gmail: new GmailConnector(),
      sheets: new SheetsConnector(),
      rdsmm: new RdsmmConnector(),
    }
  }

  get(name: string): BaseConnector {
    const connector = this.connectors[name]
    if (!connector) {
      throw new Error(`Connector not found: ${name}`)
    }
    return connector
  }

  list(): string[] {
    return Object.keys(this.connectors)
  }

  register(name: string, connector: BaseConnector): void {
    this.connectors[name] = connector
  }
}

export default new ConnectorRegistry()
