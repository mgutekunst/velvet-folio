export interface LegalOperator {
  readonly name: string;
  readonly postalAddress: string;
  readonly email: string;
}

/**
 * Operator details shown in the Impressum and privacy notice.
 */
export const LEGAL_OPERATOR: LegalOperator = {
  name: 'Manuel Gutekunst',
  postalAddress: 'Missenweg 3, 75328 Schömberg',
  email: 'oxygen-ice-gnarly@duck.com',
};
