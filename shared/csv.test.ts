import { expect, it } from 'vitest';
import { csvToLeads, parseCsv, toCsv } from './csv';

it('reads quotes, commas, line breaks and Windows files', () => {
  expect(parseCsv('\uFEFFa,"b, ""c""\nd"\r\n1,2\r\n\r\n')).toEqual([['a', 'b, "c"\nd'], ['1', '2']]);
});
it('finds columns by common names', () => {
  expect(csvToLeads('Full_Name,Mobile No.,Budget\nMeera,p:+919876543210,"₹5,00,000"')).toEqual([
    { name: 'Meera', phone: '+919876543210', value: 500000 }]);
  expect(csvToLeads('name,phone\nA,9.87654E+09')[0]!.phone).toBe('');
  expect(() => csvToLeads('foo,bar\n1,2')).toThrow('Phone');
});
it('exports safely', () => {
  expect(toCsv([['=1+1', 'a,b', -5]])).toBe('\'=1+1,"a,b",-5');
});
