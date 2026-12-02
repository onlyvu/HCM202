import React, {useState} from 'react'
import {createRoot} from 'react-dom/client'
import './studio.css'

const games = [['pairs','Ghép nhịp đoàn kết'],['council','Bàn tròn sứ giả'],['bamboo','Trồng tre hòa bình']]
function Dashboard() {
  const [tab,setTab] = useState('journey')
  return <main className="studio"><header><strong>HCM202</strong><span>Bàn điều khiển giảng viên</span></header>
    <section className="hero"><div><small>PHÒNG DIỄN TẬP</small><h1>Hành trình kết nối<br/><em>năm châu</em></h1><p>Xem hành trình, vật phẩm và các vòng thi trước giờ lên lớp.</p></div><img src="/assets/ambassador.svg" alt="Sứ giả hòa bình"/></section>
    <section className="metrics" aria-label="Thông tin phiên">{[['Thời gian phiên','00:00'],['Đã tham gia','0 / 50'],['Đang online','0'],['Câu đã chốt','0 / 15']].map(([k,v])=><article key={k}><small>{k}</small><b>{v}</b></article>)}</section>
    <nav>{[['journey','Hành trình'],['games','Minigame']].map(([id,label])=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {tab==='journey'?<section className="board"><img src="/assets/journey.svg" alt="Lộ trình minh họa năm chặng"/><ol>{['Việt Nam','Châu Á – Châu Phi','Châu Âu','Châu Mỹ','Toàn thế giới'].map((n,i)=><li key={n}><img src={'/assets/badge-'+(i+1)+'.svg'} alt=""/>{n}</li>)}</ol></section>:<section className="cards">{games.map(([id,name])=><article key={id}><img src={'/assets/'+id+'.svg'} alt=""/><h2>{name}</h2><p>Tối đa 100 điểm</p></article>)}</section>}
  </main>
}
createRoot(document.getElementById('root')).render(<Dashboard/>)
