import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { jsPDF } from 'jspdf'
import { CouponShareImage } from '@/components/qurban/CouponShareImage'
import { exportCouponImage } from '@/lib/couponExport'
import { printThermalCoupon } from '@/lib/thermalCouponPrint'
import type { QurbanCoupon } from '@/types/qurban'

export async function renderArtifact() {
  const host=document.createElement('div'); document.body.appendChild(host)
  const root=createRoot(host)
  const coupon={id:'11111111-1111-4111-8111-111111111111',coupon_number:'UJI-001',token:'22222222-2222-4222-8222-222222222222',recipient_type:'muzakki',qurban_share_id:null,status:'active',expires_at:'2099-01-01T00:00:00Z',document_identity:{id:'11111111-1111-4111-8111-111111111111',identity_name:'Nama Koreksi Uji',identity_version:17,identity_action:'corrected',verified:true,fingerprint:'test'}} as QurbanCoupon
  try {
    flushSync(()=>root.render(createElement(CouponShareImage,{coupon,recipientName:'Nama Koreksi Uji',eventName:'Event Uji'})))
    await document.fonts.ready
    const card=host.firstElementChild as HTMLElement
    const image=await exportCouponImage(card)
    const imageBytes=new Uint8Array(await image.arrayBuffer())
    const pdf=new jsPDF({unit:'mm',format:[100,140]}); pdf.addImage(imageBytes,'PNG',0,0,100,140)
    const pdfBytes=new Uint8Array(pdf.output('arraybuffer'))
    let thermalHtml=''
    const oldOpen=window.open
    window.open=(()=>({document:{write:(html:string)=>{thermalHtml=html},close:()=>{}},focus:()=>{},print:()=>{}})) as unknown as typeof window.open
    try { printThermalCoupon({qrSvgElement:card.querySelector('svg')!,couponNumber:'UJI-001',couponType:'muzakki',isShareProof:false,mosqueName:'Masjid',rows:[{label:'Nama',value:'Nama Koreksi Uji'},{label:'Identitas',value:'Koreksi #17'}]}) } finally {window.open=oldOpen}
    return { text:card.textContent, imageBytes:imageBytes.length, pngHeader:Array.from(imageBytes.slice(0,8)), pdfBytes:pdfBytes.length, pdfHeader:String.fromCharCode(...pdfBytes.slice(0,4)), thermalHtml }
  } finally { root.unmount(); host.remove() }
}
