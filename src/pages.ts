export const loadTool=()=>import('./Tool').then(m=>({default:m.Tool}))
export const loadLegal=()=>import('./Legal').then(m=>({default:m.Legal}))
