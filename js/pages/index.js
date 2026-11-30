import dashboard from './dashboard.js';
import transactions from './transactions.js';
import { foundersList, founderDetail } from './founders.js';
import { companiesList, companyDetail } from './companies.js';
import { invoicesList, invoiceEditor } from './invoices.js';
import { projectsList, projectDetail, clientsList, clientDetail } from './projects.js';
import { accounts, bills, budgets } from './money.js';
import reports from './reports.js';
import settings from './settings.js';

export const pages = {
  dashboard,
  transactions,
  founders: foundersList,
  founder: founderDetail,
  companies: companiesList,
  company: companyDetail,
  invoices: invoicesList,
  invoice: invoiceEditor,
  projects: projectsList,
  project: projectDetail,
  clients: clientsList,
  client: clientDetail,
  accounts,
  bills,
  budgets,
  reports,
  settings,
};
