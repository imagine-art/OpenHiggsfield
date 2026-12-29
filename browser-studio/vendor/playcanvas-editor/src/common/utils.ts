export const frameLimiter = (fn: (...args: any[]) => any): ((...args: any[]) => any) => {
    let called = false;
    return (...args: any[]) => {
        if (called) {
            return;
        }
        called = true;
        requestAnimationFrame(() => {
            called = false;
            fn(...args);
        });
    };
};
