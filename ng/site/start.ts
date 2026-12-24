// What the server wrote in the page itself (views/index.ejs), so that the menus
// are the right ones from the start
export interface Start {
    user: {
        username: string;
        role: 'user' | 'captain' | 'admin';
        member: { _id: string; username: string; firstname: string; lastname: string; hasPhoto: boolean } | null;
    } | null;
    version: string;
    // When this version was made (an ISO date), if known
    built: string;
}

export const START: Start = JSON.parse(document.getElementById('start')!.textContent!);
