import { initialState, transition, LONDON_RECONSTRUCTION, type CaseState, type Command, type Result } from '../case/case-core.ts';
export class CaseSession {
  private current = initialState();
  private reconstruction = LONDON_RECONSTRUCTION;
  private listeners = new Set<(result: Result) => void>();
  get state(): CaseState { return this.current; }
  replaceFrom(other:CaseSession):void {
    this.current=other.current;
    this.reconstruction=other.reconstruction;
    for(const listener of this.listeners)listener({state:this.current,accepted:true,message:'Reconstruction restored from validated local actions.'});
  }
  dispatch(command: Command): Result {
    const result = transition(this.current, command, this.reconstruction);
    this.current = result.state;
    for (const listener of this.listeners) listener(result);
    return result;
  }
  reset(reconstruction = LONDON_RECONSTRUCTION): void {
    this.reconstruction = reconstruction;
    this.current = {...initialState(),time:reconstruction.recordedIndex===0?1:0};
    for (const listener of this.listeners) listener({ state: this.current, accepted: true, message: 'New reconstruction. Inspect the instruments, then test the account.' });
  }
  subscribe(listener: (result: Result) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
