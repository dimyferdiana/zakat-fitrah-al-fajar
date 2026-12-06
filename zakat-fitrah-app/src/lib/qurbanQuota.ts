/** Default distribution entitlement from paid shares only; staff may later adjust it. */
export function defaultQurbanShareQuota(animalType: string, paymentStatus: string): number {
  if (paymentStatus !== 'lunas') return 0
  if (animalType === 'sapi') return 5
  if (animalType === 'kambing') return 3
  return 0
}
