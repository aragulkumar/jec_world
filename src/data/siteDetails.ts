import raw from '../../data/generated/site-details.json'
import type { SiteDetails } from '../contracts'

export const siteDetails = raw as unknown as SiteDetails
