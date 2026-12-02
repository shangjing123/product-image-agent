import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'造景 Studio · 商品图 Agent',description:'一张商品图，无限种好场景。上传商品照片，用对话开启你的下一次创作。',icons:{icon:'/favicon.svg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="zh-CN"><body>{children}</body></html>}
