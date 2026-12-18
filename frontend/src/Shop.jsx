import React, { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Search } from 'lucide-react'
import { money, request } from './api'

export function Catalog() {
  const [category, choose] = useState('')
  const [search, setSearch] = useState('')
  const { data, error } = useQuery({ queryKey: ['products'], queryFn: () => request('/products') })
  if (error) return <p role="alert">Could not load the catalog. Please refresh.</p>
  if (!data) return <progress className="progress" />
  const products = data.filter(p => (!category || p.category === category) &&
    p.name.toLowerCase().includes(search.trim().toLowerCase()))
  return <>
    <section className="hero-panel">
      <h1>Everyday<br />essentials.</h1>
      <p>Get face-to-face help with any order.</p>
      <a className="btn" href="#products">Shop collection <ArrowUpRight size={17} /></a>
    </section>
    <section id="products">
      <div className="row"><h2>Shop all</h2>
        <label className="input"><Search size={18} />
          <input type="search" placeholder="Search products" aria-label="Search products"
            value={search} onChange={e => setSearch(e.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2 my-5">
        {['', ...new Set(data.map(p => p.category))].map(c =>
          <button className={'btn btn-sm rounded-full ' + (category === c ? 'btn-neutral' : 'btn-ghost')}
            key={c} aria-pressed={category === c} onClick={() => choose(c)}>{c || 'All'}</button>)}
      </div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {products.map(p => <Link key={p._id} to={'/products/' + p.slug} className="tile">
          <img loading="lazy" src={p.imageUrl} alt={p.name} />
          <div className="row mt-4"><strong>{p.name}</strong>{money(p.priceCents)}</div>
          <small>{p.category}</small>
        </Link>)}
      </div>
      {!products.length && <p>No matching products.</p>}
    </section>
  </>
}

export function Product() {
  const { slug } = useParams()
  const { data: item, error } = useQuery({
    queryKey: ['products', slug], queryFn: () => request('/products/' + encodeURIComponent(slug))
  })
  if (error) return <p role="alert">{error.message}</p>
  if (!item) return <progress className="progress" />
  return <article className="grid md:grid-cols-2 gap-10 items-center">
    <img className="w-full rounded-2xl" src={item.imageUrl} alt={item.name} />
    <div className="space-y-5">
      <Link to="/">← Shop</Link><h2>{item.name}</h2>
      <p>{item.description}</p><strong className="block">{money(item.priceCents)}</strong>
    </div>
  </article>
}
