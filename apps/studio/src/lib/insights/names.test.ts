/** Tests for lib/insights/names: one key however an organisation is typed, made-up names, sector and kind of work, a model's usual name. */
import { describe, expect, it } from 'vitest';
import { nameKey, nameSignal, sameOrganisation, sectorOf, themeOf } from './names';

describe('the usual name a model gives', () => {
  it('is kept only when it is the same organisation as the name that was typed', () => {
    expect(sameOrganisation('Larkfield', 'Larkfield Group')).toBe(true);
    expect(sameOrganisation('Bank of Larkfield Corp', 'Bank of Larkfield')).toBe(true);
    expect(sameOrganisation('LFB Larkfield', 'Larkfield Group')).toBe(true);
    expect(sameOrganisation('Ashcombe', 'Ashcombe UK')).toBe(true);
    expect(sameOrganisation('Northern Lights Brewery', 'No-Li Brewhouse')).toBe(false);
    expect(sameOrganisation('Bank of Larkfield', 'Bank of Thornbury')).toBe(false);
    expect(sameOrganisation('', 'Anything')).toBe(false);
  });
});

describe('organisation names', () => {
  it('gives one key to every way of writing an organisation', () => {
    expect(nameKey('Larkfield Group plc')).toBe('larkfield');
    expect(nameKey('Larkfield')).toBe('larkfield');
    expect(nameKey('The Bank of Larkfield Corporation')).toBe('bank of larkfield');
    expect(nameKey('Hart & Penrose Group')).toBe('hart and penrose');
    expect(nameKey("L'Oréal")).toBe('l oreal');
    expect(nameKey('Group')).toBe('group');
    expect(nameKey('  Argus   (UK) ')).toBe('argus uk');
    expect(nameKey('トヨタ自動車')).toBe('トヨタ自動車');
  });

  it('knows the made-up companies of Microsoft sample data, wherever they appear in a name', () => {
    for (const name of ['Contoso', 'Contoso Ltd', 'Contoso Bank UK', 'Fabrikam, Inc.', 'Adventure Works', 'AdventureWorks Cycles', "Margie's Travel", 'Wide World Importers', 'Woodgrove Bank', 'City Power & Light', 'A. Datum Corporation']) {
      expect(nameSignal(name), name).toEqual({ kind: 'demo', reason: 'fictional' });
    }
  });

  it('knows cartoon companies only when the name is exactly one of them', () => {
    expect(nameSignal('Acme Corp')).toEqual({ kind: 'demo', reason: 'fictional' });
    expect(nameSignal('Globex')).toEqual({ kind: 'demo', reason: 'fictional' });
    expect(nameSignal('Acme Markets')).toBeNull();
    expect(nameSignal('Umbrella Health Partnership')).toBeNull();
  });

  it('knows a name made only of placeholder words', () => {
    for (const name of ['Test', 'Test customer', 'Demo company', 'Customer 1', 'Organisation 1', 'Client A', 'My company', 'New customer', 'New organisation', 'Sample', 'Example Org', 'Company X', 'asdf', 'Foo Bar', 'TBD']) {
      expect(nameSignal(name), name).toEqual({ kind: 'demo', reason: 'placeholder' });
    }
    expect(nameSignal('   ')).toEqual({ kind: 'demo', reason: 'placeholder' });
  });

  it('only hints when a test word sits in a longer name that may be real', () => {
    expect(nameSignal('Test Valley Borough Council')).toEqual({ kind: 'hint', word: 'test' });
    expect(nameSignal('Demo Day Foods')).toEqual({ kind: 'hint', word: 'demo' });
  });

  it('leaves real names alone', () => {
    for (const name of ['Larkfield Group', 'Bank of Larkfield', 'Argus', 'Oakhurst', 'The Practice plc', 'Customer Experience Partners', 'Orange', 'Brandt AG']) {
      expect(nameSignal(name), name).toBeNull();
    }
  });
});

describe('sector and kind of work from words', () => {
  it('reads the sector from the industry', () => {
    expect(sectorOf('Omnichannel bike retail, UK')).toBe('Retail & consumer');
    expect(sectorOf('UK retail banking')).toBe('Financial services');
    expect(sectorOf('Global payments and treasury services')).toBe('Financial services');
    expect(sectorOf('Health insurance')).toBe('Insurance');
    expect(sectorOf('Hospital group')).toBe('Healthcare & life sciences');
    expect(sectorOf('Local government council')).toBe('Public sector & defence');
    expect(sectorOf('Automotive manufacturing')).toBe('Manufacturing & industrial');
    expect(sectorOf('')).toBeUndefined();
    expect(sectorOf(undefined)).toBeUndefined();
    expect(sectorOf('Something unusual')).toBeUndefined();
  });

  it('reads the kind of work from the process', () => {
    expect(themeOf('Treasury tenders and client questionnaires')).toBe('Bids, tenders & proposals');
    expect(themeOf('Board and committee paper production')).toBe('Executive, board & governance');
    expect(themeOf('Click-and-collect order promise recovery')).toBe('Customer service & operations');
    expect(themeOf('Monthly close and reconciliation')).toBe('Finance, accounting & reporting');
    expect(themeOf('Supplier onboarding')).toBe('Procurement & supply chain');
    expect(themeOf('Contract redlining')).toBe('Contracts & legal');
    expect(themeOf('KYC periodic reviews')).toBe('Risk, compliance & audit');
    expect(themeOf(undefined, '')).toBeUndefined();
    expect(themeOf('Dance rehearsal')).toBeUndefined();
  });
});
