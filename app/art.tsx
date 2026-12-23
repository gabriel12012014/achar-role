import { type Category } from "../lib/model";

export function Pin({ second = false }: { second?: boolean }) {
  return <svg width="27" height="32" viewBox="0 0 30 34" fill="none" aria-hidden>
    <path d="M15 32.5C12.9 32.5 1.8 21 1.8 14.2a13.2 13.2 0 0 1 26.4 0c0 6.8-11.1 18.3-13.2 18.3Z" fill={second ? "#ff7047" : "#6e42f5"}/>
    <circle cx="15" cy="14.2" r="5" fill="white"/>
  </svg>;
}

const artwork = {
  shopping_mall: <g stroke="#6632d9">
    <path d="M10 14h24l3 23q0 2-2 2H9q-2 0-2-2z" fill="#b79bff"/>
    <path d="M34 14 31 36l6 2" fill="#8560ef"/>
    <path d="M16 18v-7a6 6 0 1 1 12 0v7"/>
    <path d="M16 27q5 6 10 0" stroke="white" strokeWidth="2.6"/>
  </g>,
  park: <g stroke="#137e57">
    <path d="M29 6l-8 13h4l-6 11h20l-6-11h4Z" fill="#80d7a4"/>
    <path d="M29 31v7M11 38h24"/>
    <path d="M5 23c0-3 1-5 3-7-1-5 3-10 8-10s8 5 8 10a10 10 0 0 1-8 17C10 33 5 29 5 23Z" fill="#5dc995"/>
    <path d="M16 20v18m0-12-4-4m4 7 5-5"/>
  </g>,
  cafe: <g stroke="#a55320">
    <path d="M29 18h5a6 6 0 0 1 0 12h-6" fill="#ffdcad"/>
    <path d="M5 16h26v9c0 6-5 11-12 11h-2C10 36 5 31 5 25Z" fill="#ffa65d"/>
    <path d="M5 37h30M12 10c2-2-2-3 0-5m7 5c2-2-2-3 0-6m7 6c2-2-2-3 0-5"/>
    <path d="M10 21v3q0 4 4 6" stroke="#fff5dd" strokeWidth="2.6"/>
  </g>,
  restaurant: <g stroke="#d44445">
    <circle cx="22" cy="23" r="11.5" fill="#ffb8b0"/>
    <circle cx="22" cy="23" r="6.75" fill="#ffe3dc"/>
    <path d="M4 7v8q0 4 3 4v18m3-30v8q0 4-3 4m0-12v8"/>
    <path d="M39 37V7c-3 1-5 9-4 16h4" fill="#ff9387"/>
  </g>,
  bar: <g stroke="#ad6a06">
    <path d="M30 17h5c7 0 5 14-1 14h-4" fill="#ffe7a6"/>
    <path d="M7 12h23v23c0 2-1 3-3 3H10q-3 0-3-3Z" fill="#ffcb48"/>
    <path d="M14 22v10m8-11v11" stroke="#fff6ca" strokeWidth="3"/>
    <path d="M7 17q-6-4-1-9 2-2 6-1c1-5 10-6 12 0 8-3 11 8 6 10H16v3a3 3 0 0 1-6 0v-3Z" fill="#fff3c8"/>
  </g>,
  movie_theater: <g stroke="#2b60b5">
    <path d="M6 18h32v17a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z" fill="#86baff"/>
    <path d="M6 18 4 11l30-7 2 7Z" fill="#add6ff"/>
    <path d="m11 10 6 5m2-7 6 5m2-7 6 5M6 24h32m-26 0 5-6m4 6 5-6m4 6 5-6"/>
    <path d="M13 31h12" stroke="white" strokeWidth="2.5"/>
  </g>,
  plaza: <g stroke="#177b91">
    <path d="M6 22h32l-4 6H10ZM17 29h10l2 8H15Z" fill="#97e4ef"/>
    <path d="M10 38h24M22 21V7m0 11c-1-11-14-12-14-2m14 2c1-11 14-12 14-2" />
    <path d="M16 21c-2-6-5-5-5-2m17 2c2-6 5-5 5-2" stroke="#34b7ca"/>
    <circle cx="22" cy="5" r="2" fill="#97e4ef"/>
  </g>,
  museum: <g stroke="#aa4387">
    <path d="M7 35h30v4H7ZM5 15h34L22 5Z" fill="#ffa6cf"/>
    <path d="M10 19h4v13h-4zm10 0h4v13h-4zm10 0h4v13h-4z" fill="#ffbddc"/>
    <circle cx="22" cy="11" r="1.4" fill="#aa4387" stroke="none"/>
  </g>,
};

export function CategoryIcon({ category }: { category: Category }) {
  return <svg className="category-icon" viewBox="0 0 44 44" fill="none" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {artwork[category]}
  </svg>;
}
