declare module 'jstat' {
  interface JStat {
    combinationln(n:number,k:number):number;
    chisquare:{cdf(x:number,df:number):number};
  }
  const jStat:JStat;
  export default jStat;
}
